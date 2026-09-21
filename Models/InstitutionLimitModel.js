// Models/InstitutionLimitModel.js
class InstitutionLimitModel {
  constructor(data = {}) {
    this.institutionId = data.institutionId || '';
    this.institutionName = data.institutionName || '';
    this.institutionType = data.institutionType || '';
    this.institutionEmail = data.institutionEmail || '';

    // Limit configuration
    this.freeLimit = Number(data.freeLimit) || 5;
    this.customLimit = Number(data.customLimit) || 0;
    this.totalLimit = this.freeLimit + this.customLimit;

    // ✅ PLAN FIELDS — CRITICAL FOR PLAN NAME
    this.planId = data.planId || null;
    this.planName = data.planName || null;
    this.planPrice = data.planPrice || null;

    // Admin tracking
    this.lastUpdatedBy = data.lastUpdatedBy || 'admin';
    this.lastUpdatedAt = data.lastUpdatedAt || new Date().toISOString();

    // History tracking
    this.limitHistory = data.limitHistory || [];

    // Timestamps
    this.createdAt = data.createdAt || new Date().toISOString();
    this.updatedAt = data.updatedAt || new Date().toISOString();
  }

  validate() {
    const errors = [];
    if (!this.institutionId) errors.push('institutionId is required');
    if (this.customLimit < 0) errors.push('customLimit cannot be negative');
    if (this.freeLimit < 0) errors.push('freeLimit cannot be negative');
    return errors;
  }

  addHistoryEntry(entry) {
    this.limitHistory.push({
      id: `hist_${Date.now()}`,
      ...entry,
      timestamp: new Date().toISOString()
    });
    this.updatedAt = new Date().toISOString();
  }

  updateLimit(newCustomLimit, updatedBy = 'admin', note = '') {
    const previousLimit = this.customLimit;

    this.customLimit = Number(newCustomLimit);
    this.totalLimit = this.freeLimit + this.customLimit;
    this.lastUpdatedBy = updatedBy;
    this.lastUpdatedAt = new Date().toISOString();
    this.updatedAt = new Date().toISOString();

    this.addHistoryEntry({
      action: 'update_limit',
      previousLimit,
      newLimit: this.customLimit,
      updatedBy,
      note
    });
  }

  // ✅ CRITICAL: toJSON must include plan fields
  toJSON() {
    return {
      institutionId: this.institutionId,
      institutionName: this.institutionName,
      institutionType: this.institutionType,
      institutionEmail: this.institutionEmail,
      freeLimit: this.freeLimit,
      customLimit: this.customLimit,
      totalLimit: this.totalLimit,
      planId: this.planId,           // ✅ MUST
      planName: this.planName,       // ✅ MUST
      planPrice: this.planPrice,     // ✅ MUST
      lastUpdatedBy: this.lastUpdatedBy,
      lastUpdatedAt: this.lastUpdatedAt,
      limitHistory: this.limitHistory,
      createdAt: this.createdAt,
      updatedAt: this.updatedAt
    };
  }
}

module.exports = InstitutionLimitModel;