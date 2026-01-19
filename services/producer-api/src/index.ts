import express, { Request, Response } from 'express';
import amqp from 'amqplib';
import { z } from 'zod';
import rateLimit from 'express-rate-limit';
import cors from 'cors';
import dotenv from 'dotenv';
import { v4 as uuidv4 } from 'uuid';

dotenv.config();

const app = express();
const port = process.env.PORT || 3000;
const rabbitmqUrl = process.env.RABBITMQ_URL || 'amqp://localhost:5672';
const eventQueue = process.env.EVENT_QUEUE || 'event_stream';

app.use(cors());
app.use(express.json());

// Rate Limiting
const limiter = rateLimit({
    windowMs: parseInt(process.env.RATE_LIMIT_WINDOW_MS || '60000'),
    max: parseInt(process.env.RATE_LIMIT_MAX_REQUESTS || '100'),
    message: { error: 'Too Many Requests' },
    standardHeaders: true,
    legacyHeaders: false,
});

app.use('/events', limiter);

// Validation Schema
const eventSchema = z.object({
    eventType: z.enum(['user.registered', 'order.placed']),
    payload: z.record(z.string(), z.any()),
});

let channel: amqp.Channel;

async function connectQueue() {
    try {
        const connection = await amqp.connect(rabbitmqUrl);
        channel = await connection.createChannel();
        await channel.assertQueue(eventQueue, { durable: true });
        console.log('Connected to RabbitMQ');
    } catch (error) {
        console.error('Failed to connect to RabbitMQ:', error);
        process.exit(1);
    }
}

app.post('/events', async (req: Request, res: Response) => {
    const result = eventSchema.safeParse(req.body);
    if (!result.success) {
        return res.status(400).json({ error: 'Invalid event payload', details: result.error.issues });
    }

    const event = {
        ...result.data,
        eventId: uuidv4(),
        timestamp: Date.now(),
    };

    try {
        const sent = channel.sendToQueue(eventQueue, Buffer.from(JSON.stringify(event)), {
            persistent: true,
        });

        if (sent) {
            return res.status(202).json({ message: 'Event accepted', eventId: event.eventId });
        } else {
            return res.status(500).json({ error: 'Failed to publish event' });
        }
    } catch (error) {
        console.error('Error publishing event:', error);
        return res.status(500).json({ error: 'Internal server error' });
    }
});

app.get('/health', (req: Request, res: Response) => {
    res.status(200).json({ status: 'UP' });
});

connectQueue().then(() => {
    app.listen(port, () => {
        console.log(`Producer API listening at http://localhost:${port}`);
    });
});
