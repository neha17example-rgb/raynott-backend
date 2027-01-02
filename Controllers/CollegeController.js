const { db } = require('../firebaseAdmin');
const { uploadToFirebase } = require('../Middleware/uploadMiddleware');
const College = require('../Models/CollegeModel');
const Review = require('../Models/CollegeReview');

// Boolean coercion helper
const toBool = (v) => v === true || v === 'true' || v === '1' || v === 1;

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

// ============ ADD COLLEGE ============
const addCollege = async (req, res) => {
  try {
    console.log('Request files:', req.files);
    console.log('Request body:', req.body);

    let placementStatistics = {};
    if (req.body.placementStatistics) {
      if (Array.isArray(req.body.placementStatistics)) {
        const jsonString = req.body.placementStatistics.find(
          (item) => typeof item === 'string' && item.startsWith('{')
        );
        if (jsonString) {
          placementStatistics = safeParse(jsonString, {});
        } else {
          placementStatistics = {
            percentage: req.body.placementStatistics[0] || '0%',
          };
        }
      } else if (typeof req.body.placementStatistics === 'string') {
        placementStatistics = safeParse(req.body.placementStatistics, {});
      }
    }

    const parsedData = {
      ...req.body,
      coursesOffered: safeParse(req.body.coursesOffered, []),
      entranceExams: safeParse(req.body.entranceExams, []),
      facilities: safeParse(req.body.facilities, []),
      socialMedia: safeParse(req.body.socialMedia, {}),
      placementStatistics: placementStatistics,
      topRecruiters: safeParse(req.body.topRecruiters, []),
      eligibilityCriteria: req.body.eligibilityCriteria || '',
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
      // NEW: home visibility flag
      showOnHome: toBool(req.body.showOnHome),
    };

    const cleanedData = cleanUndefinedValues(parsedData);

    const collegeData = new College(cleanedData);

    const validationErrors = collegeData.validate();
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
        collegeData.collegeImage = await uploadToFirebase(
          req.files.collegeImage[0],
          'colleges/images'
        );
      } catch (uploadError) {
        console.error('Failed to upload college image:', uploadError);
        collegeData.collegeImage = '';
      }
    } else {
      collegeData.collegeImage = '';
    }

    if (
      req.files &&
      req.files.photos &&
      Array.isArray(req.files.photos) &&
      req.files.photos.length > 0
    ) {
      const photoUploads = req.files.photos.map((file) =>
        uploadToFirebase(file, 'colleges/gallery').catch((error) => {
          console.error('Failed to upload photo:', file.originalname, error);
          return null;
        })
      );
      const uploadedPhotos = await Promise.all(photoUploads);
      collegeData.photos = uploadedPhotos.filter((photo) => photo !== null);
    } else {
      collegeData.photos = [];
    }

    const collegeRef = db.ref('colleges').push();
    const collegeId = collegeRef.key;

    collegeData.createdAt = new Date().toISOString();
    collegeData.updatedAt = new Date().toISOString();

    const finalData = cleanUndefinedValues({
      id: collegeId,
      ...collegeData,
    });

    await collegeRef.set(finalData);

    res.status(201).json({
      success: true,
      message: 'College added successfully',
      data: finalData,
    });
  } catch (error) {
    console.error('Error adding college:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to add college',
      error: error.message,
    });
  }
};

// ============ GET ALL COLLEGES ============
const getColleges = async (req, res) => {
  try {
    const collegesRef = db.ref('colleges');
    const snapshot = await collegesRef.once('value');
    const colleges = snapshot.val();

    res.status(200).json({
      success: true,
      data: colleges,
    });
  } catch (error) {
    console.error('Error fetching colleges:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to fetch colleges',
      error: error.message,
    });
  }
};

// ============ GET SINGLE COLLEGE ============
const getCollege = async (req, res) => {
  try {
    const { id } = req.params;
    const collegeRef = db.ref(`colleges/${id}`);
    const snapshot = await collegeRef.once('value');
    const college = snapshot.val();

    if (!college) {
      return res.status(404).json({
        success: false,
        message: 'College not found',
      });
    }

    res.status(200).json({
      success: true,
      data: college,
    });
  } catch (error) {
    console.error('Error fetching college:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to fetch college',
      error: error.message,
    });
  }
};

// ============ UPDATE COLLEGE ============
const updateCollege = async (req, res) => {
  try {
    const { id } = req.params;
    const collegeRef = db.ref(`colleges/${id}`);
    const snapshot = await collegeRef.once('value');
    const existingCollege = snapshot.val();

    if (!existingCollege) {
      return res.status(404).json({
        success: false,
        message: 'College not found',
      });
    }

    let placementStatistics = existingCollege.placementStatistics || {};
    if (req.body.placementStatistics) {
      if (Array.isArray(req.body.placementStatistics)) {
        const jsonString = req.body.placementStatistics.find(
          (item) => typeof item === 'string' && item.startsWith('{')
        );
        if (jsonString) {
          placementStatistics = safeParse(jsonString, placementStatistics);
        }
      } else if (typeof req.body.placementStatistics === 'string') {
        placementStatistics = safeParse(
          req.body.placementStatistics,
          placementStatistics
        );
      }
    }

    const updatedData = {
      ...existingCollege,
      ...req.body,
      updatedAt: new Date().toISOString(),
    };

    if (req.body.coursesOffered) {
      updatedData.coursesOffered = safeParse(
        req.body.coursesOffered,
        existingCollege.coursesOffered || []
      );
    }
    if (req.body.entranceExams) {
      updatedData.entranceExams = safeParse(
        req.body.entranceExams,
        existingCollege.entranceExams || []
      );
    }
    if (req.body.facilities) {
      updatedData.facilities = safeParse(
        req.body.facilities,
        existingCollege.facilities || []
      );
    }
    if (req.body.socialMedia) {
      updatedData.socialMedia = safeParse(
        req.body.socialMedia,
        existingCollege.socialMedia || {}
      );
    }
    if (req.body.placementStatistics) {
      updatedData.placementStatistics = placementStatistics;
    }
    if (req.body.topRecruiters) {
      updatedData.topRecruiters = safeParse(
        req.body.topRecruiters,
        existingCollege.topRecruiters || []
      );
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
          'colleges/images'
        );
      } catch (uploadError) {
        console.error('Failed to upload college image:', uploadError);
        updatedData.collegeImage = existingCollege.collegeImage || '';
      }
    }

    if (
      req.files &&
      req.files.photos &&
      Array.isArray(req.files.photos) &&
      req.files.photos.length > 0
    ) {
      const photoUploads = req.files.photos.map((file) =>
        uploadToFirebase(file, 'colleges/gallery').catch((error) => {
          console.error('Failed to upload photo:', error);
          return null;
        })
      );
      const newPhotos = await Promise.all(photoUploads);
      const validNewPhotos = newPhotos.filter((photo) => photo !== null);
      updatedData.photos = [...(existingCollege.photos || []), ...validNewPhotos];
    }

    const cleanedData = cleanUndefinedValues(updatedData);

    await collegeRef.set(cleanedData);

    res.status(200).json({
      success: true,
      message: 'College updated successfully',
      data: cleanedData,
    });
  } catch (error) {
    console.error('Error updating college:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to update college',
      error: error.message,
    });
  }
};

// ============ DELETE COLLEGE ============
const deleteCollege = async (req, res) => {
  try {
    const { id } = req.params;
    const collegeRef = db.ref(`colleges/${id}`);
    const snapshot = await collegeRef.once('value');
    const college = snapshot.val();

    if (!college) {
      return res.status(404).json({
        success: false,
        message: 'College not found',
      });
    }

    await collegeRef.remove();

    res.status(200).json({
      success: true,
      message: 'College deleted successfully',
    });
  } catch (error) {
    console.error('Error deleting college:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to delete college',
      error: error.message,
    });
  }
};

// ============ SEARCH COLLEGES ============
const searchColleges = async (req, res) => {
  try {
    const { city, state, typeOfCollege, courses, maxFee } = req.query;

    const collegesRef = db.ref('colleges');
    const snapshot = await collegesRef.once('value');
    const colleges = snapshot.val();

    if (!colleges) {
      return res.status(200).json({ success: true, data: {} });
    }

    const filteredColleges = Object.keys(colleges).reduce((result, key) => {
      const college = colleges[key];
      let include = true;

      if (city && college.city && college.city.toLowerCase() !== city.toLowerCase()) {
        include = false;
      }
      if (state && college.state && college.state.toLowerCase() !== state.toLowerCase()) {
        include = false;
      }
      if (typeOfCollege && college.typeOfCollege !== typeOfCollege) {
        include = false;
      }
      if (courses) {
        const courseList = courses.split(',');
        const hasCourse = courseList.some(
          (course) => college.coursesOffered && college.coursesOffered.includes(course)
        );
        if (!hasCourse) include = false;
      }
      if (maxFee && college.totalAnnualFee > parseInt(maxFee)) {
        include = false;
      }

      if (include) result[key] = college;
      return result;
    }, {});

    res.status(200).json({ success: true, data: filteredColleges });
  } catch (error) {
    console.error('Error searching colleges:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to search colleges',
      error: error.message,
    });
  }
};

// ============ COLLEGE TYPES ============
const getAllCollegeTypes = async (req, res) => {
  try {
    const snapshot = await db.ref('collegeTypes').once('value');
    const collegeTypes = snapshot.val();
    res.status(200).json({ success: true, data: collegeTypes || {} });
  } catch (error) {
    console.error('Error fetching college types:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to fetch college types',
      error: error.message,
    });
  }
};

const createCollegeType = async (req, res) => {
  try {
    const { name } = req.body;
    if (!name) {
      return res.status(400).json({ success: false, message: 'College type name is required' });
    }

    const snapshot = await db.ref('collegeTypes').once('value');
    const collegeTypes = snapshot.val();
    const existingType = Object.values(collegeTypes || {}).find(
      (type) => type.name.toLowerCase() === name.toLowerCase()
    );

    if (existingType) {
      return res.status(400).json({ success: false, message: 'College type already exists' });
    }

    const newTypeRef = db.ref('collegeTypes').push();
    const newType = {
      id: newTypeRef.key,
      name: name.trim(),
      createdAt: new Date().toISOString(),
    };

    await newTypeRef.set(newType);

    res.status(201).json({
      success: true,
      message: 'College type added successfully',
      data: newType,
    });
  } catch (error) {
    console.error('Error adding college type:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to add college type',
      error: error.message,
    });
  }
};

const deleteCollegeType = async (req, res) => {
  try {
    const { id } = req.params;
    const collegeTypeRef = db.ref(`collegeTypes/${id}`);
    const snapshot = await collegeTypeRef.once('value');
    const collegeType = snapshot.val();

    if (!collegeType) {
      return res.status(404).json({ success: false, message: 'College type not found' });
    }

    await collegeTypeRef.remove();
    res.status(200).json({ success: true, message: 'College type deleted successfully' });
  } catch (error) {
    console.error('Error deleting college type:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to delete college type',
      error: error.message,
    });
  }
};

// ============ REVIEWS ============
const addReview = async (req, res) => {
  try {
    const { text, rating, collegeId, author } = req.body;
    const reviewData = new Review({
      text,
      rating: parseInt(rating),
      collegeId,
      author,
    });

    const validationErrors = reviewData.validate();
    if (validationErrors.length > 0) {
      return res.status(400).json({ success: false, message: 'Validation failed', errors: validationErrors });
    }

    const collegeRef = db.ref(`colleges/${collegeId}`);
    const collegeSnapshot = await collegeRef.once('value');
    if (!collegeSnapshot.exists()) {
      return res.status(404).json({ success: false, message: 'College not found' });
    }

    const reviewRef = db.ref(`reviews/${collegeId}`).push();
    const reviewId = reviewRef.key;

    await reviewRef.set({ id: reviewId, ...reviewData });

    const reviewsSnapshot = await db.ref(`reviews/${collegeId}`).once('value');
    const reviews = reviewsSnapshot.val() || {};
    const reviewList = Object.values(reviews);
    const avgRating = reviewList.length
      ? reviewList.reduce((sum, review) => sum + review.rating, 0) / reviewList.length
      : 0;

    await collegeRef.update({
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
    const { collegeId } = req.params;
    const snapshot = await db.ref(`reviews/${collegeId}`).once('value');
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
    const { collegeId, reviewId } = req.params;
    const reviewRef = db.ref(`reviews/${collegeId}/${reviewId}`);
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
    const { collegeId, reviewId } = req.params;
    const reviewRef = db.ref(`reviews/${collegeId}/${reviewId}`);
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
    const collegeRef = db.ref(`colleges/${id}`);
    const snapshot = await collegeRef.once('value');
    const existing = snapshot.val();

    if (!existing) {
      return res.status(404).json({ success: false, message: 'College not found' });
    }

    const newValue = !existing.showOnHome;

    await collegeRef.update({
      showOnHome: newValue,
      updatedAt: new Date().toISOString(),
    });

    res.status(200).json({
      success: true,
      message: newValue ? 'College shown on Home' : 'College hidden from Home',
      data: { id, showOnHome: newValue },
    });
  } catch (error) {
    console.error('Error toggling home visibility (college):', error);
    res.status(500).json({
      success: false,
      message: 'Failed to toggle home visibility',
      error: error.message,
    });
  }
};

// ============ PUBLIC — HOME COLLEGES ============
const getHomeColleges = async (req, res) => {
  try {
    const { city } = req.query;
    const snapshot = await db.ref('colleges').once('value');
    const data = snapshot.val() || {};

    let list = Object.entries(data)
      .map(([id, c]) => ({ id, ...c }))
      .filter((c) => c.showOnHome === true);

    if (city) {
      const target = city.trim().toLowerCase();
      list = list.filter((c) => (c.city || '').trim().toLowerCase() === target);
    }

    res.status(200).json({ success: true, data: list, count: list.length });
  } catch (error) {
    console.error('Error fetching home colleges:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to fetch home colleges',
      error: error.message,
    });
  }
};

module.exports = {
  addCollege,
  getColleges,
  getCollege,
  updateCollege,
  deleteCollege,
  getAllCollegeTypes,
  createCollegeType,
  deleteCollegeType,
  searchColleges,
  addReview,
  getReviews,
  likeReview,
  dislikeReview,
  // NEW
  toggleHomeVisibility,
  getHomeColleges,
};