import mongoose from 'mongoose';

const rateLimitBucketSchema = new mongoose.Schema(
  {
    key: {
      type: String,
      required: true,
      unique: true,
    },
    totalHits: {
      type: Number,
      required: true,
      default: 0,
    },
    resetTime: {
      type: Date,
      required: true,
    },
  },
  { versionKey: false }
);

// Purge expired rate-limit windows automatically in MongoDB.
rateLimitBucketSchema.index({ resetTime: 1 }, { expireAfterSeconds: 0 });

const RateLimitBucket = mongoose.model('RateLimitBucket', rateLimitBucketSchema);

export default RateLimitBucket;

