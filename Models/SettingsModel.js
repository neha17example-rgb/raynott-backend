// Models/SettingsModel.js

class LocationModel {
  constructor(data) {
    this.id = data.id || null;
    this.name = (data.name || '').trim();
    this.isVisible = data.isVisible !== false; // default true
    this.createdAt = data.createdAt || new Date().toISOString();
    this.updatedAt = data.updatedAt || new Date().toISOString();
  }

  validate() {
    const errors = [];

    if (!this.name) {
      errors.push('Location name is required');
    }

    if (this.name && this.name.length < 2) {
      errors.push('Location name must be at least 2 characters');
    }

    if (this.name && this.name.length > 50) {
      errors.push('Location name must be less than 50 characters');
    }

    if (typeof this.isVisible !== 'boolean') {
      errors.push('isVisible must be a boolean');
    }

    return errors;
  }

  // Toggle visibility
  toggleVisibility() {
    this.isVisible = !this.isVisible;
    this.updatedAt = new Date().toISOString();
    return this.isVisible;
  }

  // Update name
  updateName(newName) {
    this.name = (newName || '').trim();
    this.updatedAt = new Date().toISOString();
  }

  toJSON() {
    return {
      name: this.name,
      isVisible: this.isVisible,
      createdAt: this.createdAt,
      updatedAt: this.updatedAt
    };
  }
}

class SettingsModel {
  constructor(data) {
    this.locations = data.locations || {};
    this.updatedAt = data.updatedAt || new Date().toISOString();
  }

  toJSON() {
    return {
      locations: this.locations,
      updatedAt: this.updatedAt
    };
  }
}

module.exports = { LocationModel, SettingsModel };