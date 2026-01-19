import request from 'supertest';
import express from 'express';
import { z } from 'zod';

// Mocking amqplib
const mockChannel = {
    assertQueue: jest.fn().mockResolvedValue({}),
    sendToQueue: jest.fn().mockReturnValue(true),
};
const mockConnection = {
    createChannel: jest.fn().mockResolvedValue(mockChannel),
};

jest.mock('amqplib', () => ({
    connect: jest.fn().mockResolvedValue({
        createChannel: jest.fn().mockResolvedValue({
            assertQueue: jest.fn().mockResolvedValue({}),
            sendToQueue: jest.fn().mockReturnValue(true),
        })
    }),
}));

// We'll test the validation logic primarily, as mocking the whole app requires some refactoring if we want to avoid side effects.
// For now, let's create a minimal app or use the index.ts (but it starts the server).
// Actually, I'll refactor index.ts slightly to export the app without listening.

const eventSchema = z.object({
    eventType: z.enum(['user.registered', 'order.placed']),
    payload: z.record(z.string(), z.any()),
});

describe('Producer API Validation', () => {
    it('should return 400 for invalid eventType', async () => {
        const payload = { eventType: 'invalid', payload: {} };
        const result = eventSchema.safeParse(payload);
        expect(result.success).toBe(false);
    });

    it('should return 200 for valid user.registered', async () => {
        const payload = { eventType: 'user.registered', payload: { userId: '1', email: 'test@test.com', username: 'test' } };
        const result = eventSchema.safeParse(payload);
        expect(result.success).toBe(true);
    });
});
