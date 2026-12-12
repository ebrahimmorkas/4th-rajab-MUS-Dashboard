// Optional MongoDB persistence of the last good snapshot.
import mongoose from 'mongoose';
import { config } from './config.js';

const Snapshot = mongoose.model(
  'Snapshot',
  new mongoose.Schema({ _id: String, data: Object, sheet: Object, syncedAt: Date }, { versionKey: false })
);

let connected = false;

export async function connectStore() {
  if (!config.mongoUri) return false;
  try {
    await mongoose.connect(config.mongoUri);
    connected = true;
    console.log('MongoDB connected');
  } catch (err) {
    console.warn('MongoDB unavailable, continuing without it:', err.message);
  }
  return connected;
}

export async function saveSnapshot(data, sheet, syncedAt) {
  if (!connected) return;
  await Snapshot.updateOne({ _id: 'latest' }, { data, sheet, syncedAt }, { upsert: true });
}

export async function loadSnapshot() {
  if (!connected) return null;
  return Snapshot.findById('latest').lean();
}
