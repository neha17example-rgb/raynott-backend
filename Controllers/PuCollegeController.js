const { db } = require('../firebaseAdmin');
const { uploadToFirebase } = require('../Middleware/uploadMiddleware');
const PUCollege = require('../Models/PuCollegeModel');
const ReviewModel = require('../Models/PuCollegeReview');

// Boolean coercion helper
const toBool = (v) => v === true || v === 'true' || v === '1' || v === 1;

// Helper function to clean undefined values from object
const cleanUndefinedValues = (obj) => {
  const cleaned = { ...obj };
  Object.keys(cleaned).forEach((key) => {
    if (cleaned[key] === undefined || cleaned[key] === null) {
      delete cleaned[key];
    }
  });
  return cleaned;
};

// Helper function for safe JSON parsing
const safeParse = (data, defaultValue = null) => {
  if (typeof data === 'string') {
    try {
      return JSON.parse(data);
    } catch (error) {
      console.error('JSON parse error:', error);
      return defaultValue !== null ? defaultValue : data;
    }
  }
  return data;
};

// ============ ADD PU COLLEGE ============
const addPUCollege = async (req, res) => {
  try {
    console.log('Request files:', req.files);
    console.log('Request body:', req.body);

    const parsedData = {
      ...req.body,
      streams: safeParse(req.body.streams, []),
      subjects: safeParse(req.body.subjects, []),
      facilities: safeParse(req.body.facilities, []),
      socialMedia: safeParse(req.body.socialMedia, {}),
      competitiveExamPrep: req.body.competitiveExamPrep || '',
      transportation: req.body.transportation || '',
      totalAnnualFee: parseInt(req.body.totalAnnualFee) || 0,
      admissionFee: parseInt(req.body.admissionFee) || 0,
      tuitionFee: parseInt(req.body.tuitionFee) || 0,
      transportFee: parseInt(req.body.transportFee) || 0,
      booksUniformsFee: parseInt(req.body.booksUniformsFee) || 0,
      establishmentYear: parseInt(req.body.establishmentYear) || 0,
      campusSize: req.body.campusSize || '',
      classrooms: req.body.classrooms || '',
      collegeImagePreview: undefined,
      rating: 0,
      reviewCount: 0,
      // NEW: home visibility flag
      showOnHome: toBool(req.body.showOnHome),
    };

    const cleanedData = cleanUndefinedValues(parsedData);

    const puCollegeData = new PUCollege(cleanedData);

    const validationErrors = puCollegeData.validate();
    if (validationErrors.length > 0) {
      return res.status(400).json({
        success: false,
        message: 'Validation failed',
        errors: validationErrors,
      });
    }

    if (
      req.files &&
      req.files.collegeImage &&
      Array.isArray(req.files.collegeImage) &&
      req.files.collegeImage[0]
    ) {
      try {
        puCollegeData.collegeImage = await uploadToFirebase(
          req.files.collegeImage[0],
          'pucolleges/images'
        );
      } catch (uploadError) {
        console.error('Failed to upload PU college image:', uploadError);
        puCollegeData.collegeImage = '';
      }
    } else {
      puCollegeData.collegeImage = '';
    }

    if (
      req.files &&
      req.files.photos &&
      Array.isArray(req.files.photos) &&
      req.files.photos.length > 0
    ) {
      const photoUploads = req.files.photos.map((file) =>
        uploadToFirebase(file, 'pucolleges/gallery').catch((error) => {
          console.error('Failed to upload photo:', file.originalname, error);
          return null;
        })
      );
      const uploadedPhotos = await Promise.all(photoUploads);
      puCollegeData.photos = uploadedPhotos.filter((photo) => photo !== null);
    } else {
      puCollegeData.photos = [];
    }

    const puCollegeRef = db.ref('pucolleges').push();
    const puCollegeId = puCollegeRef.key;

    puCollegeData.createdAt = new Date().toISOString();
    puCollegeData.updatedAt = new Date().toISOString();

    const finalData = cleanUndefinedValues({
      id: puCollegeId,
      ...puCollegeData,
    });

    await puCollegeRef.set(finalData);

    res.status(201).json({
      success: true,
      message: 'PU College added successfully',
      data: finalData,
    });
  } catch (error) {
    console.error('Error adding PU college:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to add PU college',
      error: error.message,
    });
  }
};

// ============ GET ALL PU COLLEGES ============
const getPUColleges = async (req, res) => {
  try {
    const snapshot = await db.ref('pucolleges').once('value');
    const puColleges = snapshot.val();
    res.status(200).json({ success: true, data: puColleges });
  } catch (error) {
    console.error('Error fetching PU colleges:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to fetch PU colleges',
      error: error.message,
    });
  }
};

// ============ GET SINGLE PU COLLEGE ============
const getPUCollege = async (req, res) => {
  try {
    const { id } = req.params;
    const snapshot = await db.ref(`pucolleges/${id}`).once('value');
    const puCollege = snapshot.val();

    if (!puCollege) {
      return res.status(404).json({ success: false, message: 'PU College not found' });
    }

    res.status(200).json({ success: true, data: puCollege });
  } catch (error) {
    console.error('Error fetching PU college:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to fetch PU college',
      error: error.message,
    });
  }
};

// ============ UPDATE PU COLLEGE ============
const updatePUCollege = async (req, res) => {
  try {
    const { id } = req.params;
    const puCollegeRef = db.ref(`pucolleges/${id}`);
    const snapshot = await puCollegeRef.once('value');
    const existingPUCollege = snapshot.val();

    if (!existingPUCollege) {
      return res.status(404).json({ success: false, message: 'PU College not found' });
    }

    const updatedData = {
      ...existingPUCollege,
      ...req.body,
      updatedAt: new Date().toISOString(),
    };

    if (req.body.streams) {
      updatedData.streams = safeParse(req.body.streams, existingPUCollege.streams || []);
    }
    if (req.body.subjects) {
      updatedData.subjects = safeParse(req.body.subjects, existingPUCollege.subjects || []);
    }
    if (req.body.facilities) {
      updatedData.facilities = safeParse(req.body.facilities, existingPUCollege.facilities || []);
    }
    if (req.body.socialMedia) {
      updatedData.socialMedia = safeParse(req.body.socialMedia, existingPUCollege.socialMedia || {});
    }

    // NEW: normalize showOnHome if sent
    if (req.body.showOnHome !== undefined) {
      updatedData.showOnHome = toBool(req.body.showOnHome);
    }

    if (req.body.totalAnnualFee) updatedData.totalAnnualFee = parseInt(req.body.totalAnnualFee);
    if (req.body.admissionFee) updatedData.admissionFee = parseInt(req.body.admissionFee);
    if (req.body.tuitionFee) updatedData.tuitionFee = parseInt(req.body.tuitionFee);
    if (req.body.transportFee) updatedData.transportFee = parseInt(req.body.transportFee);
    if (req.body.booksUniformsFee) updatedData.booksUniformsFee = parseInt(req.body.booksUniformsFee);
    if (req.body.establishmentYear) updatedData.establishmentYear = parseInt(req.body.establishmentYear);

    if (
      req.files &&
      req.files.collegeImage &&
      Array.isArray(req.files.collegeImage) &&
      req.files.collegeImage[0]
    ) {
      try {
        updatedData.collegeImage = await uploadToFirebase(
          req.files.collegeImage[0],
          'pucolleges/images'
        );
      } catch (uploadError) {
        console.error('Failed to upload PU college image:', uploadError);
        updatedData.collegeImage = existingPUCollege.collegeImage || '';
      }
    }

    if (
      req.files &&
      req.files.photos &&
      Array.isArray(req.files.photos) &&
      req.files.photos.length > 0
    ) {
      const photoUploads = req.files.photos.map((file) =>
        uploadToFirebase(file, 'pucolleges/gallery').catch((error) => {
          console.error('Failed to upload photo:', error);
          return null;
        })
      );
      const newPhotos = await Promise.all(photoUploads);
      const validNewPhotos = newPhotos.filter((photo) => photo !== null);
      updatedData.photos = [...(existingPUCollege.photos || []), ...validNewPhotos];
    }

    const cleanedData = cleanUndefinedValues(updatedData);
    await puCollegeRef.set(cleanedData);

    res.status(200).json({
      success: true,
      message: 'PU College updated successfully',
      data: cleanedData,
    });
  } catch (error) {
    console.error('Error updating PU college:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to update PU college',
      error: error.message,
    });
  }
};

// ============ DELETE PU COLLEGE ============
const deletePUCollege = async (req, res) => {
  try {
    const { id } = req.params;
    const puCollegeRef = db.ref(`pucolleges/${id}`);
    const snapshot = await puCollegeRef.once('value');
    const puCollege = snapshot.val();

    if (!puCollege) {
      return res.status(404).json({ success: false, message: 'PU College not found' });
    }

    await puCollegeRef.remove();
    res.status(200).json({ success: true, message: 'PU College deleted successfully' });
  } catch (error) {
    console.error('Error deleting PU college:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to delete PU college',
      error: error.message,
    });
  }
};

// ============ SEARCH PU COLLEGES ============
const searchPUColleges = async (req, res) => {
  try {
    const { city, state, typeOfCollege, streams, maxFee } = req.query;
    const snapshot = await db.ref('pucolleges').once('value');
    const puColleges = snapshot.val();

    if (!puColleges) {
      return res.status(200).json({ success: true, data: {} });
    }

    const filteredPUColleges = Object.keys(puColleges).reduce((result, key) => {
      const puCollege = puColleges[key];
      let include = true;

      if (city && puCollege.city && puCollege.city.toLowerCase() !== city.toLowerCase()) {
        include = false;
      }
      if (state && puCollege.state && puCollege.state.toLowerCase() !== state.toLowerCase()) {
        include = false;
      }
      if (typeOfCollege && puCollege.typeOfCollege !== typeOfCollege) {
        include = false;
      }
      if (streams) {
        const streamList = streams.split(',');
        const hasStream = streamList.some(
          (stream) => puCollege.streams && puCollege.streams.includes(stream)
        );
        if (!hasStream) include = false;
      }
      if (maxFee && puCollege.totalAnnualFee > parseInt(maxFee)) {
        include = false;
      }

      if (include) result[key] = puCollege;
      return result;
    }, {});

    res.status(200).json({ success: true, data: filteredPUColleges });
  } catch (error) {
    console.error('Error searching PU colleges:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to search PU colleges',
      error: error.message,
    });
  }
};

// ============ PU COLLEGE TYPES ============
const getAllPUCollegeTypes = async (req, res) => {
  try {
    const snapshot = await db.ref('puCollegeTypes').once('value');
    const puCollegeTypes = snapshot.val();
    res.status(200).json({ success: true, data: puCollegeTypes || {} });
  } catch (error) {
    console.error('Error fetching PU college types:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to fetch PU college types',
      error: error.message,
    });
  }
};

const createPUCollegeType = async (req, res) => {
  try {
    const { name } = req.body;
    if (!name) {
      return res.status(400).json({ success: false, message: 'PU College type name is required' });
    }

    const snapshot = await db.ref('puCollegeTypes').once('value');
    const puCollegeTypes = snapshot.val();
    const existingType = Object.values(puCollegeTypes || {}).find(
      (type) => type.name.toLowerCase() === name.toLowerCase()
    );

    if (existingType) {
      return res.status(400).json({ success: false, message: 'PU College type already exists' });
    }

    const newTypeRef = db.ref('puCollegeTypes').push();
    const newType = {
      id: newTypeRef.key,
      name: name.trim(),
      createdAt: new Date().toISOString(),
    };

    await newTypeRef.set(newType);

    res.status(201).json({
      success: true,
      message: 'PU College type added successfully',
      data: newType,
    });
  } catch (error) {
    console.error('Error adding PU college type:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to add PU college type',
      error: error.message,
    });
  }
};

const deletePUCollegeType = async (req, res) => {
  try {
    const { id } = req.params;
    const puCollegeTypeRef = db.ref(`puCollegeTypes/${id}`);
    const snapshot = await puCollegeTypeRef.once('value');
    const puCollegeType = snapshot.val();

    if (!puCollegeType) {
      return res.status(404).json({ success: false, message: 'PU College type not found' });
    }

    await puCollegeTypeRef.remove();
    res.status(200).json({ success: true, message: 'PU College type deleted successfully' });
  } catch (error) {
    console.error('Error deleting PU college type:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to delete PU college type',
      error: error.message,
    });
  }
};

// ============ REVIEWS ============
const addReview = async (req, res) => {
  try {
    const { text, rating, puCollegeId, author } = req.body;
    const reviewData = new ReviewModel({
      text,
      rating: parseInt(rating),
      puCollegeId,
      author,
    });

    const validationErrors = reviewData.validate();
    if (validationErrors.length > 0) {
      return res.status(400).json({ success: false, message: 'Validation failed', errors: validationErrors });
    }

    const puCollegeRef = db.ref(`pucolleges/${puCollegeId}`);
    const puCollegeSnapshot = await puCollegeRef.once('value');
    if (!puCollegeSnapshot.exists()) {
      return res.status(404).json({ success: false, message: 'PU College not found' });
    }

    const reviewRef = db.ref(`reviews/${puCollegeId}`).push();
    const reviewId = reviewRef.key;

    await reviewRef.set({ id: reviewId, ...reviewData });

    const reviewsSnapshot = await db.ref(`reviews/${puCollegeId}`).once('value');
    const reviews = reviewsSnapshot.val() || {};
    const reviewList = Object.values(reviews);
    const avgRating = reviewList.length
      ? reviewList.reduce((sum, review) => sum + review.rating, 0) / reviewList.length
      : 0;

    await puCollegeRef.update({
      rating: avgRating.toFixed(1),
      reviewCount: reviewList.length,
      updatedAt: new Date().toISOString(),
    });

    res.status(201).json({
      success: true,
      message: 'Review added successfully',
      data: { id: reviewId, ...reviewData },
    });
  } catch (error) {
    console.error('Error adding review:', error);
    res.status(500).json({ success: false, message: 'Failed to add review', error: error.message });
  }
};

const getReviews = async (req, res) => {
  try {
    const { puCollegeId } = req.params;
    const snapshot = await db.ref(`reviews/${puCollegeId}`).once('value');
    const reviews = snapshot.val() || {};
    res.status(200).json({
      success: true,
      data: Object.values(reviews),
      count: Object.keys(reviews).length,
    });
  } catch (error) {
    console.error('Error fetching reviews:', error);
    res.status(500).json({ success: false, message: 'Failed to fetch reviews', error: error.message });
  }
};

const likeReview = async (req, res) => {
  try {
    const { puCollegeId, reviewId } = req.params;
    const reviewRef = db.ref(`reviews/${puCollegeId}/${reviewId}`);
    const snapshot = await reviewRef.once('value');
    const review = snapshot.val();

    if (!review) {
      return res.status(404).json({ success: false, message: 'Review not found' });
    }

    await reviewRef.update({
      likes: (review.likes || 0) + 1,
      updatedAt: new Date().toISOString(),
    });

    res.status(200).json({ success: true, message: 'Review liked successfully' });
  } catch (error) {
    console.error('Error liking review:', error);
    res.status(500).json({ success: false, message: 'Failed to like review', error: error.message });
  }
};

const dislikeReview = async (req, res) => {
  try {
    const { puCollegeId, reviewId } = req.params;
    const reviewRef = db.ref(`reviews/${puCollegeId}/${reviewId}`);
    const snapshot = await reviewRef.once('value');
    const review = snapshot.val();

    if (!review) {
      return res.status(404).json({ success: false, message: 'Review not found' });
    }

    await reviewRef.update({
      dislikes: (review.dislikes || 0) + 1,
      updatedAt: new Date().toISOString(),
    });

    res.status(200).json({ success: true, message: 'Review disliked successfully' });
  } catch (error) {
    console.error('Error disliking review:', error);
    res.status(500).json({ success: false, message: 'Failed to dislike review', error: error.message });
  }
};

// ============ TOGGLE SHOW-ON-HOME (admin) ============
const toggleHomeVisibility = async (req, res) => {
  try {
    const { id } = req.params;
    const puCollegeRef = db.ref(`pucolleges/${id}`);
    const snapshot = await puCollegeRef.once('value');
    const existing = snapshot.val();

    if (!existing) {
      return res.status(404).json({ success: false, message: 'PU College not found' });
    }

    const newValue = !existing.showOnHome;

    await puCollegeRef.update({
      showOnHome: newValue,
      updatedAt: new Date().toISOString(),
    });

    res.status(200).json({
      success: true,
      message: newValue ? 'PU College shown on Home' : 'PU College hidden from Home',
      data: { id, showOnHome: newValue },
    });
  } catch (error) {
    console.error('Error toggling home visibility (puCollege):', error);
    res.status(500).json({
      success: false,
      message: 'Failed to toggle home visibility',
      error: error.message,
    });
  }
};

// ============ PUBLIC — HOME PU COLLEGES ============
const getHomePUColleges = async (req, res) => {
  try {
    const { city } = req.query;
    const snapshot = await db.ref('pucolleges').once('value');
    const data = snapshot.val() || {};

    let list = Object.entries(data)
      .map(([id, p]) => ({ id, ...p }))
      .filter((p) => p.showOnHome === true);

    if (city) {
      const target = city.trim().toLowerCase();
      list = list.filter((p) => (p.city || '').trim().toLowerCase() === target);
    }

    res.status(200).json({ success: true, data: list, count: list.length });
  } catch (error) {
    console.error('Error fetching home PU colleges:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to fetch home PU colleges',
      error: error.message,
    });
  }
};

module.exports = {
  addPUCollege,
  getPUColleges,
  getPUCollege,
  updatePUCollege,
  deletePUCollege,
  getAllPUCollegeTypes,
  createPUCollegeType,
  deletePUCollegeType,
  searchPUColleges,
  addReview,
  getReviews,
  likeReview,
  dislikeReview,
  // NEW
  toggleHomeVisibility,
  getHomePUColleges,
};