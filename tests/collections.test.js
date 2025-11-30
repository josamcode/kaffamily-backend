const request = require('supertest');
const app = require('../server');
const User = require('../models/User');
const Collection = require('../models/Collection');
const mongoose = require('mongoose');
const { generateToken } = require('../middleware/auth');

describe('Collections', () => {
  let authToken;
  let userId;

  beforeAll(async () => {
    await mongoose.connect(process.env.MONGODB_URI || 'mongodb://localhost:27017/kaf_test');
    
    // Create test user
    const user = await User.create({
      name: 'Test User',
      mobile: '01011111111',
      country: 'مصر',
      year: '2024',
      password: 'password123',
      status: 'approved'
    });
    userId = user._id;
    authToken = generateToken(user._id);
  });

  afterAll(async () => {
    await User.deleteMany({});
    await Collection.deleteMany({});
    await mongoose.connection.close();
  });

  describe('POST /api/collections', () => {
    it('should create a new collection', async () => {
      const collectionData = {
        name: 'Test Collection',
        description: 'Test Description',
        tags: ['test', 'sample']
      };

      const response = await request(app)
        .post('/api/collections')
        .set('Authorization', `Bearer ${authToken}`)
        .send(collectionData)
        .expect(201);

      expect(response.body.collection.name).toBe(collectionData.name);
    });

    it('should require authentication', async () => {
      const response = await request(app)
        .post('/api/collections')
        .send({ name: 'Test' })
        .expect(401);
    });
  });

  describe('GET /api/collections', () => {
    it('should get all collections', async () => {
      await Collection.create({
        name: 'Test Collection 2',
        createdBy: userId
      });

      const response = await request(app)
        .get('/api/collections')
        .set('Authorization', `Bearer ${authToken}`)
        .expect(200);

      expect(Array.isArray(response.body.collections)).toBe(true);
    });
  });
});

