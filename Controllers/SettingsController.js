// Controllers/SettingsController.js
const { db } = require('../firebaseAdmin');
const { LocationModel, VisibilityModel  } = require('../Models/SettingsModel');

const LOCATIONS_PATH = 'settings/locations';
const VISIBILITY_PATH = 'settings/visibility';

// ============ GET ALL LOCATIONS ============
const getAllLocations = async (req, res) => {
  try {
    const { visibleOnly } = req.query;

    const snapshot = await db.ref(LOCATIONS_PATH).once('value');
    const data = snapshot.val() || {};

    let locations = Object.entries(data).map(([id, loc]) => ({
      id,
      ...loc
    }));

    // Filter visible only if requested
    if (visibleOnly === 'true') {
      locations = locations.filter((l) => l.isVisible !== false);
    }

    // Sort alphabetically by name
    locations.sort((a, b) => a.name.localeCompare(b.name));

    res.status(200).json({
      success: true,
      data: locations,
      count: locations.length
    });
  } catch (error) {
    console.error('❌ Error fetching locations:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to fetch locations',
      error: error.message
    });
  }
};

// ============ GET SINGLE LOCATION ============
const getLocationById = async (req, res) => {
  try {
    const { id } = req.params;

    if (!id) {
      return res.status(400).json({ success: false, message: 'Location ID is required' });
    }

    const snapshot = await db.ref(`${LOCATIONS_PATH}/${id}`).once('value');
    const location = snapshot.val();

    if (!location) {
      return res.status(404).json({ success: false, message: 'Location not found' });
    }

    res.status(200).json({
      success: true,
      data: { id, ...location }
    });
  } catch (error) {
    console.error('❌ Error fetching location:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to fetch location',
      error: error.message
    });
  }
};

// ============ ADD LOCATION ============
const addLocation = async (req, res) => {
  try {
    const { name } = req.body;

    console.log('📝 Add location request:', req.body);

    const model = new LocationModel({ name, isVisible: true });

    const validationErrors = model.validate();
    if (validationErrors.length > 0) {
      return res.status(400).json({
        success: false,
        message: 'Validation failed',
        errors: validationErrors
      });
    }

    // Check for duplicate (case-insensitive)
    const snapshot = await db.ref(LOCATIONS_PATH).once('value');
    const existing = snapshot.val() || {};
    const duplicate = Object.values(existing).some(
      (loc) => loc.name && loc.name.toLowerCase() === model.name.toLowerCase()
    );

    if (duplicate) {
      return res.status(409).json({
        success: false,
        message: `Location "${model.name}" already exists`
      });
    }

    const locationRef = db.ref(LOCATIONS_PATH).push();
    const locationId = locationRef.key;

    const payload = {
      id: locationId,
      ...model.toJSON(),
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    };

    await locationRef.set(payload);

    console.log(`✅ Location added: ${model.name} (${locationId})`);

    res.status(201).json({
      success: true,
      message: 'Location added successfully',
      data: payload
    });
  } catch (error) {
    console.error('❌ Error adding location:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to add location',
      error: error.message
    });
  }
};

// ============ UPDATE LOCATION (name) ============
const updateLocation = async (req, res) => {
  try {
    const { id } = req.params;
    const { name } = req.body;

    if (!id) {
      return res.status(400).json({ success: false, message: 'Location ID is required' });
    }

    const locationRef = db.ref(`${LOCATIONS_PATH}/${id}`);
    const snapshot = await locationRef.once('value');
    const existing = snapshot.val();

    if (!existing) {
      return res.status(404).json({ success: false, message: 'Location not found' });
    }

    const model = new LocationModel({ ...existing, name });

    const validationErrors = model.validate();
    if (validationErrors.length > 0) {
      return res.status(400).json({
        success: false,
        message: 'Validation failed',
        errors: validationErrors
      });
    }

    // Duplicate check (exclude self)
    const allSnapshot = await db.ref(LOCATIONS_PATH).once('value');
    const all = allSnapshot.val() || {};
    const duplicate = Object.entries(all).some(
      ([key, loc]) =>
        key !== id &&
        loc.name &&
        loc.name.toLowerCase() === model.name.toLowerCase()
    );

    if (duplicate) {
      return res.status(409).json({
        success: false,
        message: `Location "${model.name}" already exists`
      });
    }

    const updates = {
      name: model.name,
      updatedAt: new Date().toISOString()
    };

    await locationRef.update(updates);

    res.status(200).json({
      success: true,
      message: 'Location updated successfully',
      data: { id, ...existing, ...updates }
    });
  } catch (error) {
    console.error('❌ Error updating location:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to update location',
      error: error.message
    });
  }
};

// ============ TOGGLE VISIBILITY (Hide / Show) ============
const toggleLocationVisibility = async (req, res) => {
  try {
    const { id } = req.params;

    if (!id) {
      return res.status(400).json({ success: false, message: 'Location ID is required' });
    }

    const locationRef = db.ref(`${LOCATIONS_PATH}/${id}`);
    const snapshot = await locationRef.once('value');
    const existing = snapshot.val();

    if (!existing) {
      return res.status(404).json({ success: false, message: 'Location not found' });
    }

    const model = new LocationModel(existing);
    const newVisibility = model.toggleVisibility();

    await locationRef.update({
      isVisible: newVisibility,
      updatedAt: new Date().toISOString()
    });

    res.status(200).json({
      success: true,
      message: newVisibility ? 'Location is now visible' : 'Location hidden',
      data: {
        id,
        ...existing,
        isVisible: newVisibility,
        updatedAt: new Date().toISOString()
      }
    });
  } catch (error) {
    console.error('❌ Error toggling visibility:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to toggle visibility',
      error: error.message
    });
  }
};

// ============ DELETE LOCATION ============
const deleteLocation = async (req, res) => {
  try {
    const { id } = req.params;

    if (!id) {
      return res.status(400).json({ success: false, message: 'Location ID is required' });
    }

    const locationRef = db.ref(`${LOCATIONS_PATH}/${id}`);
    const snapshot = await locationRef.once('value');

    if (!snapshot.exists()) {
      return res.status(404).json({ success: false, message: 'Location not found' });
    }

    await locationRef.remove();

    res.status(200).json({
      success: true,
      message: 'Location deleted successfully'
    });
  } catch (error) {
    console.error('❌ Error deleting location:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to delete location',
      error: error.message
    });
  }
};

// ============ BULK ADD LOCATIONS ============
const bulkAddLocations = async (req, res) => {
  try {
    const { locations } = req.body; // array of names

    if (!Array.isArray(locations) || locations.length === 0) {
      return res.status(400).json({
        success: false,
        message: 'locations array is required'
      });
    }

    // Load existing for duplicate check
    const snapshot = await db.ref(LOCATIONS_PATH).once('value');
    const existing = snapshot.val() || {};
    const existingNames = Object.values(existing).map((l) =>
      (l.name || '').toLowerCase()
    );

    const added = [];
    const skipped = [];

    for (const rawName of locations) {
      const name = (rawName || '').trim();
      const model = new LocationModel({ name });

      const errors = model.validate();
      if (errors.length > 0) {
        skipped.push({ name: rawName, reason: errors[0] });
        continue;
      }

      if (existingNames.includes(name.toLowerCase())) {
        skipped.push({ name, reason: 'Duplicate' });
        continue;
      }

      const locationRef = db.ref(LOCATIONS_PATH).push();
      const locationId = locationRef.key;

      const payload = {
        id: locationId,
        ...model.toJSON(),
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString()
      };

      await locationRef.set(payload);
      added.push(payload);
      existingNames.push(name.toLowerCase());
    }

    res.status(201).json({
      success: true,
      message: `${added.length} added, ${skipped.length} skipped`,
      data: { added, skipped }
    });
  } catch (error) {
    console.error('❌ Error bulk adding locations:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to add locations',
      error: error.message
    });
  }
};

const requestCity = async (req, res) => {
  try {
    const { name, note } = req.body;
    if (!name || !name.trim()) {
      return res.status(400).json({ success: false, message: 'City name required' });
    }
    const key = name.trim().toLowerCase().replace(/\s+/g, '_');
    const ref = db.ref(`settings/cityRequests/${key}`);
    const snap = await ref.once('value');
    const existing = snap.val();

    const payload = existing
      ? { ...existing, count: (existing.count || 1) + 1, lastRequestedAt: new Date().toISOString() }
      : { name: name.trim(), count: 1, status: 'pending', requestedAt: new Date().toISOString(), lastRequestedAt: new Date().toISOString(), note: note || '' };

    await ref.set(payload);
    res.status(200).json({ success: true });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

const getCityRequests = async (req, res) => {
  try {
    const snap = await db.ref('settings/cityRequests').once('value');
    const data = snap.val() || {};
    const list = Object.entries(data)
      .map(([id, v]) => ({ id, ...v }))
      .sort((a, b) => (b.count || 0) - (a.count || 0));
    res.json({ success: true, data: list });
  } catch (e) {
    res.status(500).json({ success: false, message: e.message });
  }
};

const resolveCityRequest = async (req, res) => {
  try {
    const { id } = req.params;
    await db.ref(`settings/cityRequests/${id}`).update({
      status: 'resolved',
      resolvedAt: new Date().toISOString()
    });
    res.json({ success: true });
  } catch (e) {
    res.status(500).json({ success: false, message: e.message });
  }
};
// ============ GET MENU VISIBILITY (public) ============
const getVisibility = async (req, res) => {
  try {
    const snapshot = await db.ref(VISIBILITY_PATH).once('value');
    const data = snapshot.val() || {};
    const model = new VisibilityModel(data);

    res.status(200).json({
      success: true,
      data: model.toJSON(),
    });
  } catch (error) {
    console.error('❌ Error fetching visibility:', error);
    // Fail-safe: return defaults so frontend never breaks
    res.status(200).json({
      success: true,
      data: new VisibilityModel().toJSON(),
    });
  }
};

// ============ UPDATE MENU VISIBILITY (admin, full/partial) ============
const updateVisibility = async (req, res) => {
  try {
    const { header, categories } = req.body || {};

    const snapshot = await db.ref(VISIBILITY_PATH).once('value');
    const existing = snapshot.val() || {};
    const model = new VisibilityModel(existing);

    if (header) model.merge('header', header);
    if (categories) model.merge('categories', categories);

    const errors = model.validate();
    if (errors.length > 0) {
      return res.status(400).json({
        success: false,
        message: 'Validation failed',
        errors,
      });
    }

    await db.ref(VISIBILITY_PATH).set(model.toJSON());

    res.status(200).json({
      success: true,
      message: 'Visibility updated',
      data: model.toJSON(),
    });
  } catch (error) {
    console.error('❌ Error updating visibility:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to update visibility',
      error: error.message,
    });
  }
};

// ============ TOGGLE A SINGLE FLAG (admin) ============
// PATCH /admin/settings/visibility/:group/:key
const toggleVisibilityFlag = async (req, res) => {
  try {
    const { group, key } = req.params;

    const snapshot = await db.ref(VISIBILITY_PATH).once('value');
    const existing = snapshot.val() || {};
    const model = new VisibilityModel(existing);

    const newValue = model.toggle(group, key);
    if (newValue === null) {
      return res.status(400).json({
        success: false,
        message: `Invalid visibility key: ${group}.${key}`,
      });
    }

    await db.ref(VISIBILITY_PATH).set(model.toJSON());

    res.status(200).json({
      success: true,
      message: `${group}.${key} is now ${newValue ? 'visible' : 'hidden'}`,
      data: model.toJSON(),
    });
  } catch (error) {
    console.error('❌ Error toggling visibility flag:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to toggle visibility',
      error: error.message,
    });
  }
};

module.exports = {
  getAllLocations,
  getLocationById,
  addLocation,
  updateLocation,
  toggleLocationVisibility,
  deleteLocation,
  bulkAddLocations,
  requestCity,
  getCityRequests,
  resolveCityRequest,
    getVisibility,
  updateVisibility,
  toggleVisibilityFlag,
};