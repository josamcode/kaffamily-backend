const request = require('supertest');
const app = require('../server');
const User = require('../models/User');
const mongoose = require('mongoose');

describe('Authentication', () => {
  beforeAll(async () => {
    await mongoose.connect(process.env.MONGODB_URI || 'mongodb://localhost:27017/kaf_test');
  });

  afterAll(async () => {
    await User.deleteMany({});
    await mongoose.connection.close();
  });

  describe('POST /api/auth/register', () => {
    it('should register a new user with pending status', async () => {
      const userData = {
        name: 'Test User',
        mobile: '01012345678',
        country: 'مصر',
        year: '2024',
        password: 'password123'
      };

      const response = await request(app)
        .post('/api/auth/register')
        .send(userData)
        .expect(201);

      expect(response.body.status).toBe('pending');
      expect(response.body.message).toContain('انتظار موافقة');
    });

    it('should reject invalid mobile format', async () => {
      const userData = {
        name: 'Test User',
        mobile: '1234567890',
        country: 'مصر',
        year: '2024',
        password: 'password123'
      };

      const response = await request(app)
        .post('/api/auth/register')
        .send(userData)
        .expect(400);
    });
  });

  describe('POST /api/auth/login', () => {
    it('should reject login for pending user', async () => {
      const user = await User.create({
        name: 'Pending User',
        mobile: '01087654321',
        country: 'مصر',
        year: '2024',
        password: 'password123',
        status: 'pending'
      });

      const response = await request(app)
        .post('/api/auth/login')
        .send({
          mobile: '01087654321',
          password: 'password123'
        })
        .expect(403);

      expect(response.body.status).toBe('pending');
    });
  });
});

