import admin from 'firebase-admin';
import logger from '../utils/logger.js';

let firebaseApp = null;

const initializeFirebase = () => {
  try {
    if (!firebaseApp) {
      const serviceAccount = {
        type: 'service_account',
        project_id: process.env.FIREBASE_PROJECT_ID,
        private_key_id: process.env.FIREBASE_PRIVATE_KEY_ID,
        private_key: process.env.FIREBASE_PRIVATE_KEY?.replace(/\\n/g, '\n'),
        client_email: process.env.FIREBASE_CLIENT_EMAIL,
        client_id: process.env.FIREBASE_CLIENT_ID,
      };

      firebaseApp = admin.initializeApp({
        credential: admin.credential.cert(serviceAccount),
      });

      logger.info('Firebase Admin SDK initialized');
    }
    return firebaseApp;
  } catch (error) {
    logger.error('Error initializing Firebase:', error);
    return null;
  }
};

export const getMessaging = () => {
  const app = initializeFirebase();
  return app ? admin.messaging() : null;
};

export default initializeFirebase;
