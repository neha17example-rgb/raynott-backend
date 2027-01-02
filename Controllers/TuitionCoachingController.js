const { db } = require('../firebaseAdmin');
const { uploadToFirebase } = require('../Middleware/uploadMiddleware');
const TuitionCoaching = require('../Models/TuitionCoachingModel');
const ReviewModel = require('../Models/TuitionCoachingReview');

// Boolean coercion helper
const toBool = (v) => v === true || v === 'true' || v === '1' || v === 1;

// Helper function for safe JSON parsing
const safeParse = (data, defaultValue = null, expectedType = 'any') => {
  if (typeof data === 'string') {
    try {
      return JSON.parse(data);
    } catch (error) {
      console.error(`JSON parse error for value "${data}":`, error.message);
      if (expectedType === 'array' && data.trim() !== '') {
        const splitItems = data
          .split(',')
          .map((item) => item.trim())
          .filter((item) => item !== '');
        return splitItems.length > 0 ? splitItems : defaultValue || [];
      }
      return defaultValue !== null ? defaultValue : data;
    }
  }
  return data;
};

// Normalize class ranges (e.g., '8th-12th' -> ['8th', '9th', ..., '12th'])
const normalizeClasses = (classes) => {
  if (!Array.isArray(classes)) return classes;
  const normalized = [];
  classes.forEach((classStr) => {
    if (classStr.includes('-')) {
      const [start, end] = classStr.split('-').map((s) => s.trim());
      if (start && end) {
        const startNum = parseInt(start.match(/\d+/)?.[0]) || 0;
        const endNum = parseInt(end.match(/\d+/)?.[0]) || 0;
        const suffix = start.replace(/\d+/, '').trim() || 'th';
        for (let i = startNum; i <= endNum; i++) {
          normalized.push(`${i}${suffix}`);
        }
      } else {
        normalized.push(classStr);
      }
    } else {
      normalized.push(classStr);
    }
  });
  return normalized;
};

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

// ============ ADD TUITION/COACHING ============
const addTuitionCoaching = async (req, res) => {
  try {
    console.log('Request files:', req.files);
    console.log('Request body:', req.body);

    let parsedData = {
      ...req.body,
      classes: safeParse(req.body.classes, [], 'array'),
      subjects: safeParse(req.body.subjects, [], 'array'),
      facilities: safeParse(req.body.facilities, [], 'array'),
      socialMedia: safeParse(req.body.socialMedia, {}),
      totalAnnualFee: parseInt(req.body.totalAnnualFee) || 0,
      admissionFee: parseInt(req.body.admissionFee) || 0,
      tuitionFee: parseInt(req.body.tuitionFee) || 0,
      transportFee: parseInt(req.body.transportFee) || 0,
      booksUniformsFee: parseInt(req.body.booksUniformsFee) || 0,
      establishmentYear: parseInt(req.body.establishmentYear) || 0,
      batchSize: req.body.batchSize || '',
      classDuration: req.body.classDuration || '',
      language: req.body.language || '',
      faculty: req.body.faculty || '',
      studyMaterial: req.body.studyMaterial || '',
      tests: req.body.tests || '',
      doubtSessions: req.body.doubtSessions || '',
      infrastructure: req.body.infrastructure || '',
      demoClass: req.body.demoClass || '',
      flexibleTimings: req.body.flexibleTimings || '',
      classrooms: req.body.classrooms || '',
      laboratories: req.body.laboratories || '',
      library: req.body.library || '',
      smartBoards: req.body.smartBoards || '',
      cctv: req.body.cctv || '',
      medicalRoom: req.body.medicalRoom || '',
      wifi: req.body.wifi || '',
      admissionProcess: req.body.admissionProcess || '',
      centerImagePreview: undefined,
      // NEW: home visibility flag
      showOnHome: toBool(req.body.showOnHome),
    };

    parsedData.classes = normalizeClasses(parsedData.classes);

    const cleanedData = cleanUndefinedValues(parsedData);

    const tuitionCoachingData = new TuitionCoaching(cleanedData);

    const validationErrors = tuitionCoachingData.validate();
    if (validationErrors.length > 0) {
      console.error('Validation errors:', validationErrors);
      return res.status(400).json({
        success: false,
        message: 'Validation failed',
        errors: validationErrors,
      });
    }

    if (
      req.files &&
      req.files.centerImage &&
      Array.isArray(req.files.centerImage) &&
      req.files.centerImage[0]
    ) {
      try {
        tuitionCoachingData.centerImage = await uploadToFirebase(
          req.files.centerImage[0],
          'tuitionCoaching/images'
        );
      } catch (uploadError) {
        console.error('Failed to upload center image:', uploadError);
        tuitionCoachingData.centerImage = '';
      }
    } else {
      tuitionCoachingData.centerImage = '';
    }

    if (
      req.files &&
      req.files.photos &&
      Array.isArray(req.files.photos) &&
      req.files.photos.length > 0
    ) {
      const photoUploads = req.files.photos.map((file) =>
        uploadToFirebase(file, 'tuitionCoaching/gallery').catch((error) => {
          console.error('Failed to upload photo:', file.originalname, error);
          return null;
        })
      );
      const uploadedPhotos = await Promise.all(photoUploads);
      tuitionCoachingData.photos = uploadedPhotos.filter((photo) => photo !== null);
    } else {
      tuitionCoachingData.photos = [];
    }

    const tuitionCoachingRef = db.ref('tuitionCoaching').push();
    const tuitionCoachingId = tuitionCoachingRef.key;

    tuitionCoachingData.createdAt = new Date().toISOString();
    tuitionCoachingData.updatedAt = new Date().toISOString();

    const finalData = cleanUndefinedValues({
      id: tuitionCoachingId,
      ...tuitionCoachingData,
    });

    await tuitionCoachingRef.set(finalData);

    res.status(201).json({
      success: true,
      message: 'Tuition/Coaching Center added successfully',
      data: finalData,
    });
  } catch (error) {
    console.error('Error adding tuition/coaching center:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to add tuition/coaching center',
      error: error.message,
    });
  }
};

// ============ GET ALL TUITION/COACHING ============
const getTuitionCoachings = async (req, res) => {
  try {
    const snapshot = await db.ref('tuitionCoaching').once('value');
    const tuitionCoachings = snapshot.val();
    res.status(200).json({
      success: true,
      data: tuitionCoachings || {},
    });
  } catch (error) {
    console.error('Error fetching tuition/coaching centers:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to fetch tuition/coaching centers',
      error: error.message,
    });
  }
};

// ============ GET SINGLE TUITION/COACHING ============
const getTuitionCoaching = async (req, res) => {
  try {
    const { id } = req.params;
    const snapshot = await db.ref(`tuitionCoaching/${id}`).once('value');
    const tuitionCoaching = snapshot.val();

    if (!tuitionCoaching) {
      return res.status(404).json({
        success: false,
        message: 'Tuition/Coaching Center not found',
      });
    }

    res.status(200).json({ success: true, data: tuitionCoaching });
  } catch (error) {
    console.error('Error fetching tuition/coaching center:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to fetch tuition/coaching center',
      error: error.message,
    });
  }
};

// ============ UPDATE TUITION/COACHING ============
const updateTuitionCoaching = async (req, res) => {
  try {
    const { id } = req.params;
    const tuitionCoachingRef = db.ref(`tuitionCoaching/${id}`);
    const snapshot = await tuitionCoachingRef.once('value');
    const existingTuitionCoaching = snapshot.val();

    if (!existingTuitionCoaching) {
      return res.status(404).json({
        success: false,
        message: 'Tuition/Coaching Center not found',
      });
    }

    const updatedData = {
      ...existingTuitionCoaching,
      ...req.body,
      updatedAt: new Date().toISOString(),
    };

    if (req.body.classes !== undefined) {
      updatedData.classes = normalizeClasses(
        safeParse(req.body.classes, existingTuitionCoaching.classes || [], 'array')
      );
    }
    if (req.body.subjects !== undefined) {
      updatedData.subjects = safeParse(
        req.body.subjects,
        existingTuitionCoaching.subjects || [],
        'array'
      );
    }
    if (req.body.facilities !== undefined) {
      updatedData.facilities = safeParse(
        req.body.facilities,
        existingTuitionCoaching.facilities || [],
        'array'
      );
    }
    if (req.body.socialMedia !== undefined) {
      updatedData.socialMedia = safeParse(
        req.body.socialMedia,
        existingTuitionCoaching.socialMedia || {}
      );
    }

    // NEW: normalize showOnHome if sent
    if (req.body.showOnHome !== undefined) {
      updatedData.showOnHome = toBool(req.body.showOnHome);
    }

    if (req.body.totalAnnualFee !== undefined)
      updatedData.totalAnnualFee = parseInt(req.body.totalAnnualFee) || 0;
    if (req.body.admissionFee !== undefined)
      updatedData.admissionFee = parseInt(req.body.admissionFee) || 0;
    if (req.body.tuitionFee !== undefined)
      updatedData.tuitionFee = parseInt(req.body.tuitionFee) || 0;
    if (req.body.transportFee !== undefined)
      updatedData.transportFee = parseInt(req.body.transportFee) || 0;
    if (req.body.booksUniformsFee !== undefined)
      updatedData.booksUniformsFee = parseInt(req.body.booksUniformsFee) || 0;
    if (req.body.establishmentYear !== undefined)
      updatedData.establishmentYear = parseInt(req.body.establishmentYear) || 0;

    if (
      req.files &&
      req.files.centerImage &&
      Array.isArray(req.files.centerImage) &&
      req.files.centerImage[0]
    ) {
      try {
        updatedData.centerImage = await uploadToFirebase(
          req.files.centerImage[0],
          'tuitionCoaching/images'
        );
      } catch (uploadError) {
        console.error('Failed to upload center image:', uploadError);
        updatedData.centerImage = existingTuitionCoaching.centerImage || '';
      }
    }

    if (
      req.files &&
      req.files.photos &&
      Array.isArray(req.files.photos) &&
      req.files.photos.length > 0
    ) {
      const photoUploads = req.files.photos.map((file) =>
        uploadToFirebase(file, 'tuitionCoaching/gallery').catch((error) => {
          console.error('Failed to upload photo:', error);
          return null;
        })
      );
      const newPhotos = await Promise.all(photoUploads);
      const validNewPhotos = newPhotos.filter((photo) => photo !== null);
      updatedData.photos = [...(existingTuitionCoaching.photos || []), ...validNewPhotos];
    }

    const cleanedData = cleanUndefinedValues(updatedData);
    await tuitionCoachingRef.set(cleanedData);

    res.status(200).json({
      success: true,
      message: 'Tuition/Coaching Center updated successfully',
      data: cleanedData,
    });
  } catch (error) {
    console.error('Error updating tuition/coaching center:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to update tuition/coaching center',
      error: error.message,
    });
  }
};

// ============ DELETE TUITION/COACHING ============
const deleteTuitionCoaching = async (req, res) => {
  try {
    const { id } = req.params;
    const tuitionCoachingRef = db.ref(`tuitionCoaching/${id}`);
    const snapshot = await tuitionCoachingRef.once('value');
    const tuitionCoaching = snapshot.val();

    if (!tuitionCoaching) {
      return res.status(404).json({
        success: false,
        message: 'Tuition/Coaching Center not found',
      });
    }

    await tuitionCoachingRef.remove();
    res.status(200).json({
      success: true,
      message: 'Tuition/Coaching Center deleted successfully',
    });
  } catch (error) {
    console.error('Error deleting tuition/coaching center:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to delete tuition/coaching center',
      error: error.message,
    });
  }
};

// ============ SEARCH TUITION/COACHING ============
const searchTuitionCoachings = async (req, res) => {
  try {
    const { city, typeOfCoaching, subjects, maxFee } = req.query;
    const snapshot = await db.ref('tuitionCoaching').once('value');
    const tuitionCoachings = snapshot.val();

    if (!tuitionCoachings) {
      return res.status(200).json({ success: true, data: {} });
    }

    const filteredTuitionCoachings = Object.keys(tuitionCoachings).reduce(
      (result, key) => {
        const tuitionCoaching = tuitionCoachings[key];
        let include = true;

        if (
          city &&
          tuitionCoaching.city &&
          tuitionCoaching.city.toLowerCase() !== city.toLowerCase()
        ) {
          include = false;
        }
        if (typeOfCoaching && tuitionCoaching.typeOfCoaching !== typeOfCoaching) {
          include = false;
        }
        if (subjects) {
          const subjectList = Array.isArray(subjects)
            ? subjects
            : (subjects || '').split(',').map((s) => s.trim()).filter((s) => s !== '');
          const hasSubject = subjectList.some(
            (subject) =>
              tuitionCoaching.subjects &&
              Array.isArray(tuitionCoaching.subjects) &&
              tuitionCoaching.subjects.some(
                (stored) => stored.toLowerCase() === subject.toLowerCase()
              )
          );
          if (!hasSubject) include = false;
        }
        if (maxFee && tuitionCoaching.totalAnnualFee > parseInt(maxFee)) {
          include = false;
        }

        if (include) result[key] = tuitionCoaching;
        return result;
      },
      {}
    );

    res.status(200).json({ success: true, data: filteredTuitionCoachings });
  } catch (error) {
    console.error('Error searching tuition/coaching centers:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to search tuition/coaching centers',
      error: error.message,
    });
  }
};

// ============ COACHING TYPES ============
const getAllCoachingTypes = async (req, res) => {
  try {
    const snapshot = await db.ref('coachingTypes').once('value');
    const coachingTypes = snapshot.val();
    res.status(200).json({ success: true, data: coachingTypes || {} });
  } catch (error) {
    console.error('Error fetching coaching types:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to fetch coaching types',
      error: error.message,
    });
  }
};

const createCoachingType = async (req, res) => {
  try {
    const { name } = req.body;
    if (!name) {
      return res.status(400).json({
        success: false,
        message: 'Coaching type name is required',
      });
    }

    const snapshot = await db.ref('coachingTypes').once('value');
    const coachingTypes = snapshot.val();
    const existingType = Object.values(coachingTypes || {}).find(
      (type) => type.name.toLowerCase() === name.toLowerCase()
    );

    if (existingType) {
      return res.status(400).json({
        success: false,
        message: 'Coaching type already exists',
      });
    }

    const newTypeRef = db.ref('coachingTypes').push();
    const newType = {
      id: newTypeRef.key,
      name: name.trim(),
      createdAt: new Date().toISOString(),
    };

    await newTypeRef.set(newType);

    res.status(201).json({
      success: true,
      message: 'Coaching type added successfully',
      data: newType,
    });
  } catch (error) {
    console.error('Error adding coaching type:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to add coaching type',
      error: error.message,
    });
  }
};

const deleteCoachingType = async (req, res) => {
  try {
    const { id } = req.params;
    const coachingTypeRef = db.ref(`coachingTypes/${id}`);
    const snapshot = await coachingTypeRef.once('value');
    const coachingType = snapshot.val();

    if (!coachingType) {
      return res.status(404).json({
        success: false,
        message: 'Coaching type not found',
      });
    }

    await coachingTypeRef.remove();
    res.status(200).json({
      success: true,
      message: 'Coaching type deleted successfully',
    });
  } catch (error) {
    console.error('Error deleting coaching type:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to delete coaching type',
      error: error.message,
    });
  }
};

// ============ REVIEWS ============
const addReview = async (req, res) => {
  try {
    const { tuitionCoachingId } = req.params;
    const { text, rating, author } = req.body;

    const reviewData = new ReviewModel({
      text,
      rating: parseInt(rating),
      entityId: tuitionCoachingId,
      entityType: 'tuitionCoaching',
      author,
    });

    const validationErrors = reviewData.validate();
    if (validationErrors.length > 0) {
      return res.status(400).json({
        success: false,
        message: 'Validation failed',
        errors: validationErrors,
      });
    }

    const tuitionCoachingRef = db.ref(`tuitionCoaching/${tuitionCoachingId}`);
    const tuitionCoachingSnapshot = await tuitionCoachingRef.once('value');
    if (!tuitionCoachingSnapshot.exists()) {
      return res.status(404).json({
        success: false,
        message: 'Tuition/Coaching Center not found',
      });
    }

    const reviewRef = db.ref(`reviews/${tuitionCoachingId}`).push();
    const reviewId = reviewRef.key;

    await reviewRef.set({ id: reviewId, ...reviewData });

    const reviewsSnapshot = await db.ref(`reviews/${tuitionCoachingId}`).once('value');
    const reviews = reviewsSnapshot.val() || {};
    const reviewList = Object.values(reviews);
    const avgRating = reviewList.length
      ? reviewList.reduce((sum, review) => sum + review.rating, 0) / reviewList.length
      : 0;

    await tuitionCoachingRef.update({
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
    res.status(500).json({
      success: false,
      message: 'Failed to add review',
      error: error.message,
    });
  }
};

const getReviews = async (req, res) => {
  try {
    const { tuitionCoachingId } = req.params;
    const snapshot = await db.ref(`reviews/${tuitionCoachingId}`).once('value');
    const reviews = snapshot.val() || {};
    res.status(200).json({
      success: true,
      data: Object.values(reviews),
      count: Object.keys(reviews).length,
    });
  } catch (error) {
    console.error('Error fetching reviews:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to fetch reviews',
      error: error.message,
    });
  }
};

const likeReview = async (req, res) => {
  try {
    const { tuitionCoachingId, reviewId } = req.params;
    const reviewRef = db.ref(`reviews/${tuitionCoachingId}/${reviewId}`);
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
    res.status(500).json({
      success: false,
      message: 'Failed to like review',
      error: error.message,
    });
  }
};

const dislikeReview = async (req, res) => {
  try {
    const { tuitionCoachingId, reviewId } = req.params;
    const reviewRef = db.ref(`reviews/${tuitionCoachingId}/${reviewId}`);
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
    res.status(500).json({
      success: false,
      message: 'Failed to dislike review',
      error: error.message,
    });
  }
};

// ============ TOGGLE SHOW-ON-HOME (admin) ============
const toggleHomeVisibility = async (req, res) => {
  try {
    const { id } = req.params;
    const tuitionCoachingRef = db.ref(`tuitionCoaching/${id}`);
    const snapshot = await tuitionCoachingRef.once('value');
    const existing = snapshot.val();

    if (!existing) {
      return res.status(404).json({
        success: false,
        message: 'Tuition/Coaching Center not found',
      });
    }

    const newValue = !existing.showOnHome;

    await tuitionCoachingRef.update({
      showOnHome: newValue,
      updatedAt: new Date().toISOString(),
    });

    res.status(200).json({
      success: true,
      message: newValue
        ? 'Tuition/Coaching Center shown on Home'
        : 'Tuition/Coaching Center hidden from Home',
      data: { id, showOnHome: newValue },
    });
  } catch (error) {
    console.error('Error toggling home visibility (coaching):', error);
    res.status(500).json({
      success: false,
      message: 'Failed to toggle home visibility',
      error: error.message,
    });
  }
};

// ============ PUBLIC — HOME TUITION/COACHING ============
const getHomeTuitionCoachings = async (req, res) => {
  try {
    const { city } = req.query;
    const snapshot = await db.ref('tuitionCoaching').once('value');
    const data = snapshot.val() || {};

    let list = Object.entries(data)
      .map(([id, t]) => ({ id, ...t }))
      .filter((t) => t.showOnHome === true);

    if (city) {
      const target = city.trim().toLowerCase();
      list = list.filter((t) => (t.city || '').trim().toLowerCase() === target);
    }

    res.status(200).json({ success: true, data: list, count: list.length });
  } catch (error) {
    console.error('Error fetching home tuition/coachings:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to fetch home tuition/coachings',
      error: error.message,
    });
  }
};

module.exports = {
  addTuitionCoaching,
  getTuitionCoachings,
  getTuitionCoaching,
  updateTuitionCoaching,
  deleteTuitionCoaching,
  getAllCoachingTypes,
  createCoachingType,
  deleteCoachingType,
  searchTuitionCoachings,
  addReview,
  getReviews,
  likeReview,
  dislikeReview,
  // NEW
  toggleHomeVisibility,
  getHomeTuitionCoachings,
};