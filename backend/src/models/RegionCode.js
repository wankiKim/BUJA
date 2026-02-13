import mongoose from 'mongoose';

const regionCodeSchema = new mongoose.Schema({
  code: { type: String, required: true, unique: true, index: true },
  city: { type: String, required: true },
  cityShort: { type: String, required: true, index: true },
  district: { type: String, required: true },
  districtShort: { type: String, index: true },
  parentCity: { type: String, index: true },
  aliases: [{ type: String }],
  dongAliases: [{ type: String }],
  isActive: { type: Boolean, default: true },
});

regionCodeSchema.index({ aliases: 1 });
regionCodeSchema.index({ dongAliases: 1 });

let _aliasMap = null;
let _allCodes = null;

regionCodeSchema.statics.loadCache = async function () {
  const codes = await this.find({ isActive: true }).lean();
  _allCodes = codes;
  _aliasMap = {};
  const parentCityMap = {};

  for (const entry of codes) {
    if (entry.parentCity) {
      if (!parentCityMap[entry.parentCity]) parentCityMap[entry.parentCity] = [];
      parentCityMap[entry.parentCity].push(entry.code);
    }
    const allAliases = [...(entry.aliases || []), ...(entry.dongAliases || [])];
    for (const alias of allAliases) {
      if (!_aliasMap[alias]) _aliasMap[alias] = [];
      if (!_aliasMap[alias].includes(entry.code)) {
        _aliasMap[alias].push(entry.code);
      }
    }
  }

  for (const [city, cityCodes] of Object.entries(parentCityMap)) {
    if (!_aliasMap[city]) _aliasMap[city] = [];
    _aliasMap[city] = [...new Set([..._aliasMap[city], ...cityCodes])];
  }
  return _aliasMap;
};

regionCodeSchema.statics.findCodes = function (query) {
  if (!_aliasMap) return null;
  const queryClean = query.replace(/\s+/g, '');
  const sortedAliases = Object.keys(_aliasMap).sort((a, b) => b.length - a.length);
  for (const alias of sortedAliases) {
    if (query.includes(alias) || queryClean.includes(alias)) {
      return [..._aliasMap[alias]];
    }
  }
  return null;
};

regionCodeSchema.statics.findCode = function (query) {
  const codes = this.findCodes(query);
  return codes ? codes[0] : null;
};

regionCodeSchema.statics.getAllRegions = function () {
  if (!_allCodes) return [];
  return _allCodes.map((c) => ({
    code: c.code, city: c.city, cityShort: c.cityShort,
    district: c.district, districtShort: c.districtShort, parentCity: c.parentCity,
  }));
};

regionCodeSchema.statics.isCacheLoaded = function () {
  return _aliasMap !== null;
};

regionCodeSchema.statics.clearCache = function () {
  _aliasMap = null;
  _allCodes = null;
};

const RegionCode = mongoose.model('RegionCode', regionCodeSchema);
export default RegionCode;
