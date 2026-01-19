# Event-Driven Notification System

A robust backend system that processes user-generated events asynchronously using RabbitMQ, Node.js, and MySQL.

## Architecture

The system follows an Event-Driven Architecture (EDA) with two main services:
1.  **Producer API**: A REST API that accepts events, validates them, and publishes them to RabbitMQ.
2.  **Consumer Service**: A service that subscribes to RabbitMQ, processes events, persists worker data to MySQL, and logs event status with idempotency checks.

```mermaid
graph LR
    User[Client] -->|POST /events| Producer[Producer API]
    Producer -->|Publish| RabbitMQ[RabbitMQ]
    RabbitMQ -->|Subscribe| Consumer[Consumer Service]
    Consumer -->|Update| MySQL[(MySQL DB)]
```

## Features
- **Asynchronous Processing**: Decoupled services communicating via RabbitMQ.
- **Reliability**: Message acknowledgments and retry mechanism with Dead Letter Queue (DLQ).
- **Idempotency**: Ensures events are processed only once using an `events_log` audit trail.
- **Rate Limiting**: Prevents abuse by limiting requests per IP.
- **Scalability**: Services are containerized and can be scaled independently.

## Setup Instructions

### Prerequisites
- Docker and Docker Compose

### Running the Application
1.  Clone the repository.
2.  Run the following command from the root directory:
    ```bash
    docker-compose up --build
    ```
3.  The Producer API will be available at `http://localhost:3000`.
4.  The RabbitMQ Management UI will be available at `http://localhost:15672` (guest/guest).

### API Documentation
#### POST `/events`
Accepts a JSON payload with `eventType` and `payload`.

**Example Request (User Registered):**
```json
{
  "eventType": "user.registered",
  "payload": {
    "userId": "uuid-123",
    "email": "user@example.com",
    "username": "jdoe"
  }
}
```

**Example Request (Order Placed):**
```json
{
  "eventType": "order.placed",
  "payload": {
    "orderId": "order-456",
    "userId": "uuid-123",
    "totalAmount": 99.99
  }
}
```

## Testing
To run tests for individual services:
```bash
cd services/producer-api && npm test
cd services/consumer && npm test
```

## Performance
The system is designed to handle sustained loads by leveraging RabbitMQ's queuing capabilities. Rate limiting is set to 100 requests per minute by default (configurable via `.env`).

### Load Testing
To verify the system can handle a sustained load of 100 events/sec:
1.  Ensure the services are running: `docker-compose up`.
2.  Navigate to the `scripts` directory: `cd scripts`.
3.  Install dependencies: `npm install`.
4.  Run the load test: `node load-test.js`.
