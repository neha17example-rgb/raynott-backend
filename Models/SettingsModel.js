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
// ---- Menu visibility defaults ----
const DEFAULT_VISIBILITY = {
  header: {
    schools: true,
    colleges: true,
    pu: true,
    coaching: true,
    allTeachers: true,
    contact: true,
    login: true,
  },
  categories: {
    schools: true,
    colleges: true,
    puCollege: true,
    coaching: true,
    allTeachers: true,
    bestSellers: true,
  },
};

class VisibilityModel {
  constructor(data = {}) {
    const h = data.header || {};
    const c = data.categories || {};

    // Merge with defaults so missing keys always fall back to true
    this.header = { ...DEFAULT_VISIBILITY.header };
    Object.keys(DEFAULT_VISIBILITY.header).forEach((k) => {
      if (typeof h[k] === 'boolean') this.header[k] = h[k];
    });

    this.categories = { ...DEFAULT_VISIBILITY.categories };
    Object.keys(DEFAULT_VISIBILITY.categories).forEach((k) => {
      if (typeof c[k] === 'boolean') this.categories[k] = c[k];
    });

    this.updatedAt = data.updatedAt || new Date().toISOString();
  }

  validate() {
    const errors = [];
    const check = (group, obj, allowed) => {
      Object.keys(obj).forEach((k) => {
        if (!allowed.includes(k)) {
          errors.push(`${group}.${k} is not a valid key`);
        }
        if (typeof obj[k] !== 'boolean') {
          errors.push(`${group}.${k} must be a boolean`);
        }
      });
    };
    check('header', this.header, Object.keys(DEFAULT_VISIBILITY.header));
    check('categories', this.categories, Object.keys(DEFAULT_VISIBILITY.categories));
    return errors;
  }

  // Only accepts keys that exist in defaults — ignores unknown keys
  merge(group, patch = {}) {
    if (group !== 'header' && group !== 'categories') return;
    Object.keys(patch).forEach((k) => {
      if (k in DEFAULT_VISIBILITY[group] && typeof patch[k] === 'boolean') {
        this[group][k] = patch[k];
      }
    });
    this.updatedAt = new Date().toISOString();
  }

  toggle(group, key) {
    if (!(group in DEFAULT_VISIBILITY)) return null;
    if (!(key in DEFAULT_VISIBILITY[group])) return null;
    this[group][key] = !this[group][key];
    this.updatedAt = new Date().toISOString();
    return this[group][key];
  }

  toJSON() {
    return {
      header: this.header,
      categories: this.categories,
      updatedAt: this.updatedAt,
    };
  }
}

// Boolean coercion helper — accepts true/'true'/'1', returns false otherwise
function toBool(v) {
  return v === true || v === 'true' || v === '1' || v === 1;
}

module.exports = { LocationModel, SettingsModel, VisibilityModel, DEFAULT_VISIBILITY,toBool };
