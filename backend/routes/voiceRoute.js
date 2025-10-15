// backend/routes/voiceRoute.js//
import express from 'express';
import { handleIncomingCall, callPatientReminder } from '../controllers/voiceCallController.js';

const voiceRouter = express.Router();

voiceRouter.post('/handle-call', handleIncomingCall);
voiceRouter.post('/reminder-message', (req, res) => {
    const { appointmentId } = req.query;
    res.type('text/xml').send(`
        <Response>
            <Say voice="woman" language="en-IN">
                This is a reminder for your appointment tomorrow. Please arrive 10 minutes early. Thank you.
            </Say>
        </Response>
    `);
});

export default voiceRouter;