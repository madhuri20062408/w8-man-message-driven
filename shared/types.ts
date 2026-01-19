export type EventType = 'user.registered' | 'order.placed';

export interface EventPayload {
    eventType: EventType;
    payload: any;
    timestamp?: number;
    eventId?: string;
}

export interface UserRegisteredPayload {
    userId: string;
    email: string;
    username: string;
}

export interface OrderPlacedPayload {
    orderId: string;
    userId: string;
    totalAmount: number;
}
