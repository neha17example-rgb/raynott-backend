const { db } = require('../firebaseAdmin');
const { uploadToFirebase } = require('../Middleware/uploadMiddleware');
const Teacher = require('../Models/TeachersModel');
const ReviewModel = require('../Models/TeacherReview');

// Boolean coercion helper
const toBool = (v) => v === true || v === 'true' || v === '1' || v === 1;

// ============ ADD TEACHER ============
const addTeacher = async (req, res) => {
  try {
    console.log('Request files:', req.files);
    console.log('Request body:', req.body);

    const parsedData = {
      ...req.body,
      facilities: req.body.facilities ? JSON.parse(req.body.facilities) : [],
      socialMedia: req.body.socialMedia ? JSON.parse(req.body.socialMedia) : {},
      // NEW: home visibility flag
      showOnHome: toBool(req.body.showOnHome),
    };

    const teacherData = new Teacher(parsedData);

    const validationErrors = teacherData.validate();
    if (validationErrors.length > 0) {
      return res.status(400).json({
        success: false,
        message: 'Validation failed',
        errors: validationErrors,
      });
    }

    if (
      req.files &&
      req.files.profileImage &&
      Array.isArray(req.files.profileImage) &&
      req.files.profileImage[0]
    ) {
      try {
        teacherData.profileImage = await uploadToFirebase(
          req.files.profileImage[0],
          'teachers/images'
        );
      } catch (uploadError) {
        console.error('Failed to upload profile image:', uploadError);
        teacherData.profileImage = '';
      }
    } else {
      teacherData.profileImage = '';
    }

    const teacherRef = db.ref('teachers').push();
    const teacherId = teacherRef.key;

    teacherData.createdAt = new Date().toISOString();
    teacherData.updatedAt = new Date().toISOString();

    await teacherRef.set({
      id: teacherId,
      ...teacherData,
    });

    res.status(201).json({
      success: true,
      message: 'Teacher added successfully',
      data: {
        id: teacherId,
        ...teacherData,
      },
    });
  } catch (error) {
    console.error('Error adding teacher:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to add teacher',
      error: error.message,
    });
  }
};

// ============ GET ALL TEACHERS ============
const getTeachers = async (req, res) => {
  try {
    const snapshot = await db.ref('teachers').once('value');
    const teachers = snapshot.val();
    res.status(200).json({
      success: true,
      data: teachers || {},
    });
  } catch (error) {
    console.error('Error fetching teachers:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to fetch teachers',
      error: error.message,
    });
  }
};

// ============ GET PROFESSIONAL TEACHERS ============
const getProfessionalTeachers = async (req, res) => {
  try {
    const { city, subjects, maxHourlyRate, minHourlyRate, teachingMode } = req.query;

    const professionalTypes = ['School', 'College', 'PU College', 'Coaching Institute'];
    const institutionTypes = professionalTypes.join(',');

    const filteredData = await getFilteredTeachers({
      city,
      subjects,
      institutionType: institutionTypes,
      maxHourlyRate,
      minHourlyRate,
      teachingMode,
    });

    res.status(200).json({
      success: true,
      data: filteredData,
      count: Object.keys(filteredData).length,
    });
  } catch (error) {
    console.error('Error fetching professional teachers:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to fetch professional teachers',
      error: error.message,
    });
  }
};

// ============ GET PERSONAL MENTORS ============
const getPersonalMentors = async (req, res) => {
  try {
    const { city, subjects, maxHourlyRate, minHourlyRate, teachingMode } = req.query;

    const personalType = 'Personal Mentor';
    const institutionType = personalType;

    const filteredData = await getFilteredTeachers({
      city,
      subjects,
      institutionType,
      maxHourlyRate,
      minHourlyRate,
      teachingMode,
    });

    res.status(200).json({
      success: true,
      data: filteredData,
      count: Object.keys(filteredData).length,
    });
  } catch (error) {
    console.error('Error fetching personal mentors:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to fetch personal mentors',
      error: error.message,
    });
  }
};

// ============ HELPER — FILTER TEACHERS ============
const getFilteredTeachers = async (queryParams) => {
  const {
    city,
    subjects,
    institutionType,
    maxHourlyRate,
    minHourlyRate,
    teachingMode,
  } = queryParams;

  console.log('Query Parameters:', queryParams);

  const snapshot = await db.ref('teachers').once('value');
  const teachers = snapshot.val();

  if (!teachers) {
    return {};
  }

  const institutionTypes = institutionType
    ? institutionType.toLowerCase().split(',').map((type) => type.trim())
    : [];
  const subjectList = subjects
    ? subjects.toLowerCase().split(',').map((sub) => sub.trim())
    : [];
  const teachingModes = teachingMode
    ? teachingMode.toLowerCase().split(',').map((mode) => mode.trim())
    : [];

  const filteredTeachers = Object.keys(teachers).reduce((result, key) => {
    const teacher = teachers[key];
    let include = true;

    if (city && teacher.city) {
      const normalizedCity =
        city.toLowerCase() === 'bengaluru' ? 'bangalore' : city.toLowerCase();
      if (teacher.city.toLowerCase() !== normalizedCity) {
        include = false;
      }
    }

    if (subjectList.length > 0 && teacher.subjects) {
      const teacherSubjects = teacher.subjects
        .toLowerCase()
        .split(',')
        .map((s) => s.trim());
      if (
        !subjectList.some((qSub) =>
          teacherSubjects.some((tSub) => tSub.includes(qSub))
        )
      ) {
        include = false;
      }
    }

    if (institutionTypes.length > 0 && teacher.institutionType) {
      if (!institutionTypes.includes(teacher.institutionType.toLowerCase().trim())) {
        include = false;
      }
    }

    if (teachingModes.length > 0 && teacher.teachingMode) {
      if (!teachingModes.includes(teacher.teachingMode.toLowerCase().trim())) {
        include = false;
      }
    }

    if (minHourlyRate && teacher.hourlyRate) {
      const rate = parseFloat(teacher.hourlyRate.replace(/[^0-9.-]+/g, ''));
      if (isNaN(rate) || rate < parseFloat(minHourlyRate)) {
        include = false;
      }
    }

    if (maxHourlyRate && teacher.hourlyRate) {
      const rate = parseFloat(teacher.hourlyRate.replace(/[^0-9.-]+/g, ''));
      if (isNaN(rate) || rate > parseFloat(maxHourlyRate)) {
        include = false;
      }
    }

    if (include) {
      result[key] = teacher;
    }

    return result;
  }, {});

  return filteredTeachers;
};

// ============ GET SINGLE TEACHER ============
const getTeacher = async (req, res) => {
  try {
    const { id } = req.params;
    const snapshot = await db.ref(`teachers/${id}`).once('value');
    const teacher = snapshot.val();

    if (!teacher) {
      return res.status(404).json({ success: false, message: 'Teacher not found' });
    }

    res.status(200).json({ success: true, data: teacher });
  } catch (error) {
    console.error('Error fetching teacher:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to fetch teacher',
      error: error.message,
    });
  }
};

// ============ UPDATE TEACHER ============
const updateTeacher = async (req, res) => {
  try {
    const { id } = req.params;
    const teacherRef = db.ref(`teachers/${id}`);
    const snapshot = await teacherRef.once('value');
    const existingTeacher = snapshot.val();

    if (!existingTeacher) {
      return res.status(404).json({ success: false, message: 'Teacher not found' });
    }

    const updatedData = {
      ...existingTeacher,
      ...req.body,
      facilities: req.body.facilities
        ? JSON.parse(req.body.facilities)
        : existingTeacher.facilities,
      socialMedia: req.body.socialMedia
        ? JSON.parse(req.body.socialMedia)
        : existingTeacher.socialMedia,
      updatedAt: new Date().toISOString(),
    };

    // NEW: normalize showOnHome if sent
    if (req.body.showOnHome !== undefined) {
      updatedData.showOnHome = toBool(req.body.showOnHome);
    }

    if (
      req.files &&
      req.files.profileImage &&
      Array.isArray(req.files.profileImage) &&
      req.files.profileImage[0]
    ) {
      try {
        updatedData.profileImage = await uploadToFirebase(
          req.files.profileImage[0],
          'teachers/images'
        );
      } catch (uploadError) {
        console.error('Failed to upload profile image:', uploadError);
        updatedData.profileImage = existingTeacher.profileImage || '';
      }
    }

    await teacherRef.set(updatedData);

    res.status(200).json({
      success: true,
      message: 'Teacher updated successfully',
      data: updatedData,
    });
  } catch (error) {
    console.error('Error updating teacher:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to update teacher',
      error: error.message,
    });
  }
};

// ============ DELETE TEACHER ============
const deleteTeacher = async (req, res) => {
  try {
    const { id } = req.params;
    const teacherRef = db.ref(`teachers/${id}`);
    const snapshot = await teacherRef.once('value');
    const teacher = snapshot.val();

    if (!teacher) {
      return res.status(404).json({ success: false, message: 'Teacher not found' });
    }

    await teacherRef.remove();
    res.status(200).json({
      success: true,
      message: 'Teacher deleted successfully',
    });
  } catch (error) {
    console.error('Error deleting teacher:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to delete teacher',
      error: error.message,
    });
  }
};

// ============ FILTERED TEACHERS (kept for compatibility) ============
const getTeachersWithFilters = async (req, res) => {
  try {
    const {
      city,
      subjects,
      institutionType,
      maxHourlyRate,
      minHourlyRate,
      teachingMode,
    } = req.query;

    const filteredData = await getFilteredTeachers({
      city,
      subjects,
      institutionType,
      maxHourlyRate,
      minHourlyRate,
      teachingMode,
    });

    res.status(200).json({
      success: true,
      data: filteredData,
      count: Object.keys(filteredData).length,
    });
  } catch (error) {
    console.error('Error fetching filtered teachers:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to fetch teachers',
      error: error.message,
    });
  }
};

// ============ PROFESSIONAL TEACHER DETAILS ============
const getProfessionalTeacherDetails = async (req, res) => {
  try {
    const { id } = req.params;
    const snapshot = await db.ref(`teachers/${id}`).once('value');
    const teacher = snapshot.val();

    if (!teacher) {
      return res.status(404).json({ success: false, message: 'Teacher not found' });
    }

    const professionalTypes = ['school', 'college', 'pu college', 'coaching institute'];
    const teacherType = teacher.institutionType
      ? teacher.institutionType.toLowerCase().trim()
      : '';

    if (!professionalTypes.includes(teacherType)) {
      return res.status(400).json({
        success: false,
        message: 'This teacher is not a professional teacher',
      });
    }

    const professionalTeacherData = {
      id,
      basicInfo: {
        name: teacher.name || 'Not specified',
        profileImage: teacher.profileImage || '',
        institutionType: teacher.institutionType || 'Not specified',
        subjects: teacher.subjects
          ? teacher.subjects.split(',').map((s) => s.trim())
          : [],
        qualification: teacher.qualification || 'Not specified',
        experience: teacher.experience || 'Not specified',
        rating: parseFloat(teacher.rating) || 4.5,
        city: teacher.city || 'Not specified',
        address: teacher.address || 'Not specified',
      },
      teachingDetails: {
        hourlyRate: teacher.hourlyRate || 'Not specified',
        monthlyPackage: teacher.monthlyPackage || 'Not specified',
        demoFee: teacher.demoFee || 'Not specified',
        teachingMode: teacher.teachingMode || 'Not specified',
        sessionDuration: teacher.sessionDuration || 'Not specified',
        studentLevel: teacher.studentLevel || 'Not specified',
        classSize: teacher.classSize || 'Not specified',
        teachingApproach: teacher.teachingApproach || 'Not specified',
        studyMaterials: teacher.studyMaterials || 'Not specified',
        examPreparation: teacher.examPreparation || 'Not specified',
      },
      specialization: {
        specialization: teacher.specialization
          ? teacher.specialization.split(',').map((s) => s.trim())
          : [],
        certifications: teacher.certifications
          ? teacher.certifications.split(',').map((c) => c.trim())
          : [],
        languages: teacher.languages
          ? teacher.languages.split(',').map((l) => l.trim())
          : [],
      },
      availability: {
        availability: teacher.availability || 'Not specified',
        onlinePlatform: teacher.onlinePlatform || 'Not specified',
        progressReports: teacher.progressReports || 'Not specified',
        performanceTracking: teacher.performanceTracking || 'Not specified',
        teachingProcess: teacher.teachingProcess || 'Not specified',
      },
      facilities: teacher.facilities || [],
      about: teacher.about || 'No description available',
      contact: {
        phone: teacher.phone || 'Not specified',
        email: teacher.email || 'Not specified',
        website: teacher.website || '',
        socialMedia: teacher.socialMedia || {},
        googleMapsEmbedUrl: teacher.googleMapsEmbedUrl || '',
      },
      timestamps: {
        createdAt: teacher.createdAt,
        updatedAt: teacher.updatedAt,
      },
    };

    res.status(200).json({
      success: true,
      message: 'Professional teacher details retrieved successfully',
      data: professionalTeacherData,
    });
  } catch (error) {
    console.error('Error fetching professional teacher details:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to fetch professional teacher details',
      error: error.message,
    });
  }
};

// ============ PERSONAL MENTOR DETAILS ============
const getPersonalMentorDetails = async (req, res) => {
  try {
    const { id } = req.params;
    const snapshot = await db.ref(`teachers/${id}`).once('value');
    const teacher = snapshot.val();

    if (!teacher) {
      return res.status(404).json({ success: false, message: 'Mentor not found' });
    }

    const personalType = 'personal mentor';
    const teacherType = teacher.institutionType
      ? teacher.institutionType.toLowerCase().trim()
      : '';

    if (teacherType !== personalType) {
      return res.status(400).json({
        success: false,
        message: 'This teacher is not a personal mentor',
      });
    }

    const personalMentorData = {
      id,
      basicInfo: {
        name: teacher.name || 'Not specified',
        profileImage: teacher.profileImage || '',
        institutionType: teacher.institutionType || 'Personal Mentor',
        subjects: teacher.subjects
          ? teacher.subjects.split(',').map((s) => s.trim())
          : [],
        qualification: teacher.qualification || 'Not specified',
        experience: teacher.experience || 'Not specified',
        rating: parseFloat(teacher.rating) || 4.5,
        city: teacher.city || 'Not specified',
        address: teacher.address || 'Not specified',
      },
      mentoringDetails: {
        hourlyRate: teacher.hourlyRate || 'Not specified',
        monthlyPackage: teacher.monthlyPackage || 'Not specified',
        demoFee: teacher.demoFee || 'Not specified',
        mentoringMode: teacher.teachingMode || 'Not specified',
        sessionDuration: teacher.sessionDuration || 'Not specified',
        studentLevel: teacher.studentLevel || 'Not specified',
        classSize: teacher.classSize || 'Not specified',
        mentoringApproach: teacher.teachingApproach || 'Not specified',
        studyMaterials: teacher.studyMaterials || 'Not specified',
        specialization: teacher.specialization
          ? teacher.specialization.split(',').map((s) => s.trim())
          : [],
      },
      expertise: {
        certifications: teacher.certifications
          ? teacher.certifications.split(',').map((c) => c.trim())
          : [],
        languages: teacher.languages
          ? teacher.languages.split(',').map((l) => l.trim())
          : [],
        skills: teacher.specialization
          ? teacher.specialization.split(',').map((s) => s.trim())
          : [],
      },
      availability: {
        availability: teacher.availability || 'Not specified',
        onlinePlatform: teacher.onlinePlatform || 'Not specified',
        progressTracking: teacher.performanceTracking || 'Not specified',
        mentoringProcess: teacher.teachingProcess || 'Not specified',
        personalizedGuidance: teacher.progressReports || 'Not specified',
      },
      facilities: teacher.facilities || [],
      about: teacher.about || 'No description available',
      contact: {
        phone: teacher.phone || 'Not specified',
        email: teacher.email || 'Not specified',
        website: teacher.website || '',
        socialMedia: teacher.socialMedia || {},
        googleMapsEmbedUrl: teacher.googleMapsEmbedUrl || '',
      },
      timestamps: {
        createdAt: teacher.createdAt,
        updatedAt: teacher.updatedAt,
      },
    };

    res.status(200).json({
      success: true,
      message: 'Personal mentor details retrieved successfully',
      data: personalMentorData,
    });
  } catch (error) {
    console.error('Error fetching personal mentor details:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to fetch personal mentor details',
      error: error.message,
    });
  }
};

// ============ SEARCH BY NAME ============
const searchProfessionalTeachersByName = async (req, res) => {
  try {
    const { name, city, subjects, maxHourlyRate, minHourlyRate, teachingMode } = req.query;

    if (!name) {
      return res.status(400).json({
        success: false,
        message: 'Name query parameter is required',
      });
    }

    const professionalTypes = ['School', 'College', 'PU College', 'Coaching Institute'];
    const institutionTypes = professionalTypes.join(',');

    const filteredData = await getFilteredTeachers({
      name,
      city,
      subjects,
      institutionType: institutionTypes,
      maxHourlyRate,
      minHourlyRate,
      teachingMode,
    });

    res.status(200).json({
      success: true,
      data: filteredData,
      count: Object.keys(filteredData).length,
    });
  } catch (error) {
    console.error('Error searching professional teachers:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to search professional teachers',
      error: error.message,
    });
  }
};

const searchPersonalMentorsByName = async (req, res) => {
  try {
    const { name, city, subjects, maxHourlyRate, minHourlyRate, teachingMode } = req.query;

    if (!name) {
      return res.status(400).json({
        success: false,
        message: 'Name query parameter is required',
      });
    }

    const personalType = 'Personal Mentor';
    const institutionType = personalType;

    const filteredData = await getFilteredTeachers({
      name,
      city,
      subjects,
      institutionType,
      maxHourlyRate,
      minHourlyRate,
      teachingMode,
    });

    res.status(200).json({
      success: true,
      data: filteredData,
      count: Object.keys(filteredData).length,
    });
  } catch (error) {
    console.error('Error searching personal mentors:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to search personal mentors',
      error: error.message,
    });
  }
};

// ============ REVIEWS ============
const addProfessionalReview = async (req, res) => {
  try {
    const { teacherId } = req.params;
    const { text, rating, author } = req.body;

    const teacherRef = db.ref(`teachers/${teacherId}`);
    const teacherSnapshot = await teacherRef.once('value');
    const teacher = teacherSnapshot.val();
    if (!teacher) {
      return res.status(404).json({ success: false, message: 'Teacher not found' });
    }
    const professionalTypes = ['school', 'college', 'pu college', 'coaching institute'];
    if (!professionalTypes.includes(teacher.institutionType?.toLowerCase())) {
      return res.status(400).json({
        success: false,
        message: 'Teacher is not a professional teacher',
      });
    }

    const reviewData = new ReviewModel({
      text,
      rating: parseInt(rating),
      entityId: teacherId,
      entityType: 'professional_teacher',
      author: author || 'Anonymous',
    });

    const validationErrors = reviewData.validate();
    if (validationErrors.length > 0) {
      return res.status(400).json({
        success: false,
        message: 'Validation failed',
        errors: validationErrors,
      });
    }

    const reviewRef = db.ref(`reviews/professional/${teacherId}`).push();
    const reviewId = reviewRef.key;

    await reviewRef.set({ id: reviewId, ...reviewData });

    const reviewsSnapshot = await db
      .ref(`reviews/professional/${teacherId}`)
      .once('value');
    const reviews = reviewsSnapshot.val() || {};
    const reviewList = Object.values(reviews);
    const avgRating = reviewList.length
      ? reviewList.reduce((sum, review) => sum + review.rating, 0) / reviewList.length
      : 0;

    await teacherRef.update({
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
    console.error('Error adding professional review:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to add review',
      error: error.message,
    });
  }
};

const addPersonalReview = async (req, res) => {
  try {
    const { teacherId } = req.params;
    const { text, rating, author } = req.body;

    const teacherRef = db.ref(`teachers/${teacherId}`);
    const teacherSnapshot = await teacherRef.once('value');
    const teacher = teacherSnapshot.val();
    if (!teacher) {
      return res.status(404).json({ success: false, message: 'Mentor not found' });
    }
    if (teacher.institutionType?.toLowerCase() !== 'personal mentor') {
      return res.status(400).json({
        success: false,
        message: 'Teacher is not a personal mentor',
      });
    }

    const reviewData = new ReviewModel({
      text,
      rating: parseInt(rating),
      entityId: teacherId,
      entityType: 'personal_mentor',
      author: author || 'Anonymous',
    });

    const validationErrors = reviewData.validate();
    if (validationErrors.length > 0) {
      return res.status(400).json({
        success: false,
        message: 'Validation failed',
        errors: validationErrors,
      });
    }

    const reviewRef = db.ref(`reviews/personal/${teacherId}`).push();
    const reviewId = reviewRef.key;

    await reviewRef.set({ id: reviewId, ...reviewData });

    const reviewsSnapshot = await db
      .ref(`reviews/personal/${teacherId}`)
      .once('value');
    const reviews = reviewsSnapshot.val() || {};
    const reviewList = Object.values(reviews);
    const avgRating = reviewList.length
      ? reviewList.reduce((sum, review) => sum + review.rating, 0) / reviewList.length
      : 0;

    await teacherRef.update({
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
    console.error('Error adding personal review:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to add review',
      error: error.message,
    });
  }
};

const getProfessionalReviews = async (req, res) => {
  try {
    const { teacherId } = req.params;
    const snapshot = await db.ref(`reviews/professional/${teacherId}`).once('value');
    const reviews = snapshot.val() || {};
    res.status(200).json({
      success: true,
      data: Object.values(reviews),
      count: Object.keys(reviews).length,
    });
  } catch (error) {
    console.error('Error fetching professional reviews:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to fetch reviews',
      error: error.message,
    });
  }
};

const getPersonalReviews = async (req, res) => {
  try {
    const { teacherId } = req.params;
    const snapshot = await db.ref(`reviews/personal/${teacherId}`).once('value');
    const reviews = snapshot.val() || {};
    res.status(200).json({
      success: true,
      data: Object.values(reviews),
      count: Object.keys(reviews).length,
    });
  } catch (error) {
    console.error('Error fetching personal reviews:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to fetch reviews',
      error: error.message,
    });
  }
};

const likeProfessionalReview = async (req, res) => {
  try {
    const { teacherId, reviewId } = req.params;
    const reviewRef = db.ref(`reviews/professional/${teacherId}/${reviewId}`);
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
    console.error('Error liking professional review:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to like review',
      error: error.message,
    });
  }
};

const likePersonalReview = async (req, res) => {
  try {
    const { teacherId, reviewId } = req.params;
    const reviewRef = db.ref(`reviews/personal/${teacherId}/${reviewId}`);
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
    console.error('Error liking personal review:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to like review',
      error: error.message,
    });
  }
};

const dislikeProfessionalReview = async (req, res) => {
  try {
    const { teacherId, reviewId } = req.params;
    const reviewRef = db.ref(`reviews/professional/${teacherId}/${reviewId}`);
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
    console.error('Error disliking professional review:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to dislike review',
      error: error.message,
    });
  }
};

const dislikePersonalReview = async (req, res) => {
  try {
    const { teacherId, reviewId } = req.params;
    const reviewRef = db.ref(`reviews/personal/${teacherId}/${reviewId}`);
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
    console.error('Error disliking personal review:', error);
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
    const teacherRef = db.ref(`teachers/${id}`);
    const snapshot = await teacherRef.once('value');
    const existing = snapshot.val();

    if (!existing) {
      return res.status(404).json({ success: false, message: 'Teacher not found' });
    }

    const newValue = !existing.showOnHome;

    await teacherRef.update({
      showOnHome: newValue,
      updatedAt: new Date().toISOString(),
    });

    res.status(200).json({
      success: true,
      message: newValue ? 'Teacher shown on Home' : 'Teacher hidden from Home',
      data: { id, showOnHome: newValue },
    });
  } catch (error) {
    console.error('Error toggling home visibility (teacher):', error);
    res.status(500).json({
      success: false,
      message: 'Failed to toggle home visibility',
      error: error.message,
    });
  }
};

// ============ PUBLIC — HOME TEACHERS ============
const getHomeTeachers = async (req, res) => {
  try {
    const { city } = req.query;
    const snapshot = await db.ref('teachers').once('value');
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
    console.error('Error fetching home teachers:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to fetch home teachers',
      error: error.message,
    });
  }
};

module.exports = {
  addTeacher,
  getTeachers,
  getProfessionalTeachers,
  getPersonalMentors,
  getTeacher,
  updateTeacher,
  deleteTeacher,
  getTeachersWithFilters,
  getProfessionalTeacherDetails,
  getPersonalMentorDetails,
  searchProfessionalTeachersByName,
  searchPersonalMentorsByName,
  addProfessionalReview,
  addPersonalReview,
  getProfessionalReviews,
  getPersonalReviews,
  likeProfessionalReview,
  likePersonalReview,
  dislikeProfessionalReview,
  dislikePersonalReview,
  // NEW
  toggleHomeVisibility,
  getHomeTeachers,
};