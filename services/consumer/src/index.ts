import amqp from 'amqplib';
import mysql from 'mysql2/promise';
import dotenv from 'dotenv';
import pino from 'pino';

dotenv.config();
const logger = {
    info: (msg: string) => console.log(`INFO: ${msg}`),
    warn: (msg: string) => console.log(`WARN: ${msg}`),
    error: (msg: string) => console.log(`ERROR: ${msg}`),
};

const rabbitmqUrl = process.env.RABBITMQ_URL || 'amqp://localhost:5672';
const eventQueue = process.env.EVENT_QUEUE || 'event_stream';
const dbConfig = {
    host: process.env.DATABASE_HOST || 'localhost',
    user: process.env.DATABASE_USER || 'root',
    password: process.env.DATABASE_PASSWORD || 'root_password',
    database: process.env.DATABASE_NAME || 'event_db',
};

async function start() {
    let connection;
    try {
        connection = await amqp.connect(rabbitmqUrl);
        const channel = await connection.createChannel();

        const db = await mysql.createPool(dbConfig);

        await channel.assertQueue(eventQueue, { durable: true });

        // DLQ configuration
        const dlq = process.env.DLQ_QUEUE || 'event_stream_dlq';
        await channel.assertQueue(dlq, { durable: true });

        logger.info('Connected to RabbitMQ and MySQL');

        channel.consume(eventQueue, async (msg) => {
            if (msg) {
                let content;
                try {
                    content = JSON.parse(msg.content.toString());
                } catch (e) {
                    logger.error(`Failed to parse message content: ${msg.content.toString()}`);
                    channel.ack(msg);
                    return;
                }
                const { eventId, eventType, payload } = content;

                logger.info(`Processing event ${eventType} ${eventId}`);

                try {
                    // Idempotency Check
                    const [existing]: any = await db.query('SELECT status FROM events_log WHERE event_id = ?', [eventId]);
                    if (existing.length > 0) {
                        logger.warn(`Event already processed or in progress. Skipping. ${eventId}`);
                        channel.ack(msg);
                        return;
                    }

                    // Initial log
                    await db.query(
                        'INSERT INTO events_log (event_id, event_type, payload_snapshot, status) VALUES (?, ?, ?, ?)',
                        [eventId, eventType, JSON.stringify(payload), 'PENDING']
                    );

                    if (eventType === 'user.registered') {
                        await db.query(
                            'INSERT INTO users (id, email, username) VALUES (?, ?, ?)',
                            [payload.userId, payload.email, payload.username]
                        );
                    } else if (eventType === 'order.placed') {
                        // Simulate notification
                        logger.info(
                            `Simulating email notification for Order ID: ${payload.orderId} to User ID: ${payload.userId} with total: ${payload.totalAmount}`
                        );
                    }

                    // Update status to PROCESSED
                    await db.query(
                        'UPDATE events_log SET status = ?, processed_at = NOW() WHERE event_id = ?',
                        ['PROCESSED', eventId]
                    );

                    channel.ack(msg);
                    logger.info(`Event processed successfully ${eventId}`);

                } catch (error: any) {
                    logger.error(`Error processing event ${eventId} ${error.message}`);

                    // Log failure
                    await db.query(
                        'INSERT INTO events_log (event_id, event_type, payload_snapshot, status, error_details) VALUES (?, ?, ?, ?, ?) ON DUPLICATE KEY UPDATE status = ?, error_details = ?',
                        [eventId, eventType, JSON.stringify(payload), 'FAILED', error.message, 'FAILED', error.message]
                    );

                    const retryCount = (msg.properties.headers?.['x-retry-count'] || 0) + 1;
                    const maxRetries = parseInt(process.env.MAX_RETRIES || '3');

                    if (retryCount <= maxRetries) {
                        logger.info(`Retrying event ${eventId} count ${retryCount}`);
                        channel.publish('', eventQueue, msg.content, {
                            persistent: true,
                            headers: { 'x-retry-count': retryCount }
                        });
                    } else {
                        logger.error(`Max retries reached. Moving to DLQ. ${eventId}`);
                        channel.publish('', dlq, msg.content, { persistent: true });
                    }

                    channel.ack(msg);
                }
            }
        });

    } catch (error: any) {
        logger.error(`Consumer failed to start ${error.message}`);
        setTimeout(start, 5000); // Retry connection
    }
}

// Simple health check server
import express, { Request, Response } from 'express';
const app = express();
app.get('/health', (req: Request, res: Response) => res.json({ status: 'UP' }));
app.listen(4000, () => logger.info('Health check server running on 4000'));

start();
