import mongoose from 'mongoose';

const appConfigSchema = new mongoose.Schema({
  key: { type: String, required: true, unique: true, index: true },
  value: { type: mongoose.Schema.Types.Mixed, required: true },
  description: { type: String },
  updatedAt: { type: Date, default: Date.now },
});

let _configCache = {};

appConfigSchema.statics.loadCache = async function () {
  const configs = await this.find().lean();
  _configCache = {};
  for (const config of configs) {
    _configCache[config.key] = config.value;
  }
  return _configCache;
};

appConfigSchema.statics.get = function (key, defaultValue = null) {
  return _configCache[key] !== undefined ? _configCache[key] : defaultValue;
};

appConfigSchema.statics.set = async function (key, value, description = '') {
  await this.findOneAndUpdate(
    { key },
    { key, value, description, updatedAt: new Date() },
    { upsert: true }
  );
  _configCache[key] = value;
};

appConfigSchema.statics.isCacheLoaded = function () {
  return Object.keys(_configCache).length > 0;
};

appConfigSchema.statics.clearCache = function () {
  _configCache = {};
};

const AppConfig = mongoose.model('AppConfig', appConfigSchema);
export default AppConfig;
