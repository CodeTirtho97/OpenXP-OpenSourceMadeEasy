import { Schema, model } from 'mongoose';

/** Tiny key → time store for the monitor. Holds one document: the heartbeat (`_id: "heartbeat"`). */
const systemStateSchema = new Schema({
  _id: { type: String, required: true },
  at: { type: Date, required: true },
});

export const SystemState = model('SystemState', systemStateSchema);
