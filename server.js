const express = require('express');
const cors = require('cors');
const mongoose = require('mongoose');
const path = require('path');
require('dotenv').config();

const app = express();
const ROOT_DIR = __dirname;
const isProduction = process.env.NODE_ENV === 'production';
const PORT = Number(process.env.PORT) || 3000;

const PAGE_ROUTE_MAP = new Map([
  ['/', 'index.html'],
  ['/index', 'index.html'],
  ['/index.html', 'index.html'],
  ['/login', 'login.html'],
  ['/login.html', 'login.html'],
  ['/admin', 'admin.html'],
  ['/admin.html', 'admin.html'],
  ['/editor', 'editor.html'],
  ['/editor.html', 'editor.html'],
  ['/parents', 'parents.html'],
  ['/parents.html', 'parents.html']
]);

app.disable('x-powered-by');
app.set('trust proxy', 1);

app.use(cors());
app.use(express.json({ limit: '50mb' }));
app.use(express.urlencoded({ limit: '50mb', extended: true }));

// Serve only public certificate assets from disk.
app.use('/assets', express.static(path.join(ROOT_DIR, 'assets'), {
  etag: true,
  maxAge: isProduction ? '7d' : 0
}));

function sendPage(res, fileName){
  return res.sendFile(path.join(ROOT_DIR, fileName));
}

PAGE_ROUTE_MAP.forEach((fileName, routePath) => {
  app.get(routePath, (_req, res) => sendPage(res, fileName));
});

mongoose.set('bufferCommands', false);

const certificateSchema = new mongoose.Schema({
  id: { type: String, required: true, unique: true },
  registrationNumber: { type: String, required: true, index: true },
  studentName: { type: String, required: true },
  studentCategory: { type: String, required: true },
  certificationNumber: String,
  certificationType: String,
  completionDate: String,
  certificateLink: String,
  grade: String,
  hours: String,
  image: { type: String },
  savedAt: { type: Date, default: Date.now },
  updatedAt: { type: Date, default: Date.now }
});

const Certificate = mongoose.model('Certificate', certificateSchema);

const mongoURL =
  process.env.MONGODB_URI ||
  process.env.MONGO_URL ||
  'mongodb://localhost:27017/certificates';

const mongoOptions = {
  serverSelectionTimeoutMS: 10000,
  socketTimeoutMS: 20000
};

let isMongoConnected = false;
let reconnectTimer = null;
let isConnecting = false;

function scheduleReconnect(delayMs = 5000){
  if(reconnectTimer) return;
  reconnectTimer = setTimeout(() => {
    reconnectTimer = null;
    connectMongo();
  }, delayMs);
}

async function connectMongo(){
  if(isConnecting) return;
  isConnecting = true;
  try {
    await mongoose.connect(mongoURL, mongoOptions);
    isMongoConnected = true;
    console.log('MongoDB connected');
  } catch (err) {
    isMongoConnected = false;
    console.error('MongoDB connection failed:', err.message);
    scheduleReconnect(5000);
  } finally {
    isConnecting = false;
  }
}

mongoose.connection.on('connected', () => {
  isMongoConnected = true;
});

mongoose.connection.on('disconnected', () => {
  isMongoConnected = false;
  console.warn('MongoDB disconnected');
  scheduleReconnect(5000);
});

mongoose.connection.on('error', (err) => {
  isMongoConnected = false;
  console.error('MongoDB error:', err.message);
});

connectMongo();

function isMongoReady(){
  return isMongoConnected && mongoose.connection.readyState === 1;
}

function requireMongoConnection(_req, res, next){
  if(isMongoReady()){
    return next();
  }

  return res.status(503).json({
    error: 'قاعدة البيانات غير متاحة حاليا',
    code: 'DB_UNAVAILABLE',
    details: 'تحقق من إعدادات MongoDB Atlas (IP whitelist + MONGODB_URI)'
  });
}

app.post('/api/certificates/save', async (req, res) => {
  if(!isMongoReady()) return requireMongoConnection(req, res);

  try {
    const { registrationNumber, studentName, studentCategory, certification, image, id } = req.body;

    if(!registrationNumber || !studentName || !studentCategory){
      return res.status(400).json({
        error: 'بيانات ناقصة - يجب تحديد رقم القيد والاسم والفئة'
      });
    }

    const certId = id || Date.now().toString();
    const certData = {
      id: certId,
      registrationNumber,
      studentName,
      studentCategory,
      ...certification,
      image: image || null,
      savedAt: new Date(),
      updatedAt: new Date()
    };

    const certificate = await Certificate.findOneAndUpdate(
      { id: certId },
      certData,
      { new: true, upsert: true }
    );

    res.json({
      success: true,
      message: 'تم حفظ الشهادة بنجاح',
      id: certId,
      certificate
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'خطأ في حفظ الشهادة' });
  }
});

app.get('/api/certificates/list', async (req, res) => {
  if(!isMongoReady()) return requireMongoConnection(req, res);

  try {
    const certificates = await Certificate.find().select('-image');
    res.json(certificates);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'خطأ في جلب الشهادات' });
  }
});

app.get('/api/certificates/:id', async (req, res) => {
  if(!isMongoReady()) return requireMongoConnection(req, res);

  try {
    const certificate = await Certificate.findOne({ id: req.params.id });
    if(certificate){
      return res.json(certificate);
    }
    return res.status(404).json({ error: 'الشهادة غير موجودة' });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'خطأ في جلب الشهادة' });
  }
});

app.get('/api/certificates/image/:id', async (req, res) => {
  if(!isMongoReady()) return requireMongoConnection(req, res);

  try {
    const certificate = await Certificate.findOne({ id: req.params.id });
    if(!certificate || !certificate.image){
      return res.status(404).json({ error: 'الصورة غير موجودة' });
    }

    const base64Data = certificate.image.includes(',')
      ? certificate.image.split(',')[1]
      : certificate.image;

    const imageBuffer = Buffer.from(base64Data, 'base64');
    res.setHeader('Content-Type', 'image/png');
    res.send(imageBuffer);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'خطأ في تحميل الصورة' });
  }
});

app.get('/api/certificates/search/byRegNumber/:regNum', async (req, res) => {
  if(!isMongoReady()) return requireMongoConnection(req, res);

  try {
    const certificate = await Certificate.findOne({ registrationNumber: req.params.regNum });
    if(certificate){
      return res.json(certificate);
    }
    return res.status(404).json({ error: 'الشهادة غير موجودة' });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'خطأ في البحث عن الشهادة' });
  }
});

app.delete('/api/certificates/:id', async (req, res) => {
  if(!isMongoReady()) return requireMongoConnection(req, res);

  try {
    const result = await Certificate.deleteOne({ id: req.params.id });
    if(result.deletedCount > 0){
      return res.json({ success: true, message: 'تم حذف الشهادة بنجاح' });
    }
    return res.status(404).json({ error: 'الشهادة غير موجودة' });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'خطأ في حذف الشهادة' });
  }
});

app.get('/health', (_req, res) => {
  const mongoStates = {
    0: 'disconnected',
    1: 'connected',
    2: 'connecting',
    3: 'disconnecting'
  };

  res.json({
    ok: true,
    uptime: process.uptime(),
    mongo: {
      connected: isMongoConnected,
      state: mongoStates[mongoose.connection.readyState] || 'unknown'
    },
    timestamp: new Date().toISOString()
  });
});

app.get('/api/health', (_req, res) => {
  const mongoStates = {
    0: 'disconnected',
    1: 'connected',
    2: 'connecting',
    3: 'disconnecting'
  };

  res.json({
    ok: true,
    mongo: {
      connected: isMongoConnected,
      state: mongoStates[mongoose.connection.readyState] || 'unknown'
    },
    timestamp: new Date().toISOString()
  });
});

app.use('/api', (_req, res) => {
  res.status(404).json({ error: 'API route not found' });
});

const server = app.listen(PORT, () => {
  console.log(`Certificate server running on port ${PORT}`);
  console.log('Health endpoint: /health');
});

function shutdown(signal){
  console.log(`Received ${signal}. Closing server...`);
  server.close(async () => {
    try {
      await mongoose.connection.close(false);
    } catch (error) {
      console.error('Error while closing MongoDB connection:', error.message);
    } finally {
      process.exit(0);
    }
  });

  // Force exit if graceful shutdown takes too long.
  setTimeout(() => process.exit(1), 10000).unref();
}

['SIGINT', 'SIGTERM'].forEach((signal) => {
  process.on(signal, () => shutdown(signal));
});
