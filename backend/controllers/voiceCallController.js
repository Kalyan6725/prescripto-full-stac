// backend/controllers/voiceCallController.js
import exotelClient from '../config/exotel.js';
import doctorModel from '../models/doctorModel.js';
import userModel from '../models/userModel.js';
import appointmentModel from '../models/appointmentModel.js';

// Store call session state (use Redis in production)
const callSessions = new Map();

// Handle incoming call webhook
export const handleIncomingCall = async (req, res) => {
    const { CallSid, CallFrom, Digits } = req.body;
    
    let session = callSessions.get(CallSid) || { step: 'welcome' };
    
    try {
        let response;
        
        switch(session.step) {
            case 'welcome':
                response = await welcomeMessage(CallSid, CallFrom);
                break;
            case 'verify_user':
                response = await verifyUser(CallSid, CallFrom, Digits);
                break;
            case 'select_speciality':
                response = await selectSpeciality(CallSid, Digits);
                break;
            case 'select_doctor':
                response = await selectDoctor(CallSid, Digits, session.speciality);
                break;
            case 'select_date':
                response = await selectDate(CallSid, Digits, session.doctorId);
                break;
            case 'select_time':
                response = await selectTime(CallSid, Digits, session);
                break;
            case 'confirm_booking':
                response = await confirmBooking(CallSid, Digits, session);
                break;
        }
        
        res.type('text/xml').send(response);
        
    } catch (error) {
        console.error(error);
        res.type('text/xml').send(generateErrorResponse());
    }
};

const welcomeMessage = async (CallSid, phoneNumber) => {
    // Check if user exists
    const user = await userModel.findOne({ phone: phoneNumber });
    
    if (user) {
        callSessions.set(CallSid, { step: 'select_speciality', userId: user._id });
        return `
            <Response>
                <Gather numDigits="1" action="/api/voice/handle-call" method="POST">
                    <Say voice="woman" language="en-IN">
                        Welcome to Prescripto, ${user.name}. 
                        Press 1 for General Physician.
                        Press 2 for Gynecologist.
                        Press 3 for Dermatologist.
                        Press 4 for Pediatrician.
                        Press 5 for Neurologist.
                    </Say>
                </Gather>
            </Response>
        `;
    } else {
        callSessions.set(CallSid, { step: 'new_user_registration' });
        return `
            <Response>
                <Say voice="woman" language="en-IN">
                    You are not registered. Please visit our website or call our helpline for registration.
                </Say>
                <Hangup/>
            </Response>
        `;
    }
};

const selectSpeciality = async (CallSid, digit) => {
    const specialities = {
        '1': 'General physician',
        '2': 'Gynecologist',
        '3': 'Dermatologist',
        '4': 'Pediatricians',
        '5': 'Neurologist'
    };
    
    const speciality = specialities[digit];
    if (!speciality) return generateErrorResponse();
    
    const doctors = await doctorModel.find({ speciality, available: true }).limit(5);
    
    if (doctors.length === 0) {
        return `
            <Response>
                <Say voice="woman" language="en-IN">
                    Sorry, no doctors available in this speciality. Please try again later.
                </Say>
                <Hangup/>
            </Response>
        `;
    }
    
    let session = callSessions.get(CallSid);
    session.step = 'select_doctor';
    session.speciality = speciality;
    session.doctors = doctors.map(d => d._id.toString());
    callSessions.set(CallSid, session);
    
    let sayText = `Available doctors: `;
    doctors.forEach((doc, idx) => {
        sayText += `Press ${idx + 1} for Doctor ${doc.name}. `;
    });
    
    return `
        <Response>
            <Gather numDigits="1" action="/api/voice/handle-call" method="POST">
                <Say voice="woman" language="en-IN">${sayText}</Say>
            </Gather>
        </Response>
    `;
};

const selectDoctor = async (CallSid, digit, speciality) => {
    let session = callSessions.get(CallSid);
    const doctorIndex = parseInt(digit) - 1;
    
    if (doctorIndex < 0 || doctorIndex >= session.doctors.length) {
        return generateErrorResponse();
    }
    
    const doctorId = session.doctors[doctorIndex];
    session.step = 'select_date';
    session.doctorId = doctorId;
    callSessions.set(CallSid, session);
    
    return `
        <Response>
            <Gather numDigits="1" action="/api/voice/handle-call" method="POST">
                <Say voice="woman" language="en-IN">
                    Press 1 for today.
                    Press 2 for tomorrow.
                    Press 3 for day after tomorrow.
                </Say>
            </Gather>
        </Response>
    `;
};

const selectDate = async (CallSid, digit, doctorId) => {
    const dateOffsets = { '1': 0, '2': 1, '3': 2 };
    const offset = dateOffsets[digit];
    
    if (offset === undefined) return generateErrorResponse();
    
    let date = new Date();
    date.setDate(date.getDate() + offset);
    
    const slotDate = `${date.getDate()}_${date.getMonth() + 1}_${date.getFullYear()}`;
    
    // Get available slots (simplified - similar to Appointment.jsx logic)
    const doctor = await doctorModel.findById(doctorId);
    const bookedSlots = doctor.slots_booked[slotDate] || [];
    
    // Generate available time slots
    const allSlots = ['10:00', '10:30', '11:00', '11:30', '14:00', '14:30', '15:00'];
    const availableSlots = allSlots.filter(slot => !bookedSlots.includes(slot)).slice(0, 5);
    
    if (availableSlots.length === 0) {
        return `
            <Response>
                <Say voice="woman" language="en-IN">
                    No slots available for this date. Please try another date.
                </Say>
                <Hangup/>
            </Response>
        `;
    }
    
    let session = callSessions.get(CallSid);
    session.step = 'select_time';
    session.slotDate = slotDate;
    session.availableSlots = availableSlots;
    callSessions.set(CallSid, session);
    
    let sayText = `Available time slots: `;
    availableSlots.forEach((slot, idx) => {
        sayText += `Press ${idx + 1} for ${slot}. `;
    });
    
    return `
        <Response>
            <Gather numDigits="1" action="/api/voice/handle-call" method="POST">
                <Say voice="woman" language="en-IN">${sayText}</Say>
            </Gather>
        </Response>
    `;
};

const selectTime = async (CallSid, digit, session) => {
    const slotIndex = parseInt(digit) - 1;
    
    if (slotIndex < 0 || slotIndex >= session.availableSlots.length) {
        return generateErrorResponse();
    }
    
    const slotTime = session.availableSlots[slotIndex];
    session.step = 'confirm_booking';
    session.slotTime = slotTime;
    callSessions.set(CallSid, session);
    
    const doctor = await doctorModel.findById(session.doctorId);
    
    return `
        <Response>
            <Gather numDigits="1" action="/api/voice/handle-call" method="POST">
                <Say voice="woman" language="en-IN">
                    Your appointment with Doctor ${doctor.name} on ${session.slotDate.replace(/_/g, ' ')} at ${slotTime}.
                    Press 1 to confirm. Press 2 to cancel.
                </Say>
            </Gather>
        </Response>
    `;
};

const confirmBooking = async (CallSid, digit, session) => {
    if (digit !== '1') {
        callSessions.delete(CallSid);
        return `
            <Response>
                <Say voice="woman" language="en-IN">Booking cancelled. Thank you.</Say>
                <Hangup/>
            </Response>
        `;
    }
    
    try {
        // Create appointment (similar to bookAppointment in userController.js)
        const user = await userModel.findById(session.userId).select('-password');
        const doctor = await doctorModel.findById(session.doctorId).select('-password');
        
        // Update slots
        let slots_booked = doctor.slots_booked;
        if (!slots_booked[session.slotDate]) {
            slots_booked[session.slotDate] = [];
        }
        slots_booked[session.slotDate].push(session.slotTime);
        
        const appointmentData = {
            userId: session.userId,
            docId: session.doctorId,
            userData: user,
            docData: doctor,
            amount: doctor.fees,
            slotTime: session.slotTime,
            slotDate: session.slotDate,
            date: Date.now(),
            bookedViaPhone: true  // New field to track phone bookings
        };
        
        const newAppointment = new appointmentModel(appointmentData);
        await newAppointment.save();
        await doctorModel.findByIdAndUpdate(session.doctorId, { slots_booked });
        
        callSessions.delete(CallSid);
        
        return `
            <Response>
                <Say voice="woman" language="en-IN">
                    Your appointment is confirmed. You will receive a confirmation SMS shortly. Thank you for using Prescripto.
                </Say>
                <Hangup/>
            </Response>
        `;
        
    } catch (error) {
        console.error(error);
        return generateErrorResponse();
    }
};

const generateErrorResponse = () => {
    return `
        <Response>
            <Say voice="woman" language="en-IN">
                Invalid input. Please try again.
            </Say>
            <Hangup/>
        </Response>
    `;
};

// Outbound call to patient for appointment reminder
export const callPatientReminder = async (appointmentId) => {
    try {
        const appointment = await appointmentModel.findById(appointmentId);
        const user = await userModel.findById(appointment.userId);
        
        const response = await exotelClient.post('/Calls/connect.json', new URLSearchParams({
            From: process.env.EXOTEL_VIRTUAL_NUMBER,
            To: user.phone,
            Url: `${process.env.BACKEND_URL}/api/voice/reminder-message?appointmentId=${appointmentId}`
        }));
        
        console.log('Reminder call initiated:', response.data);
        
    } catch (error) {
        console.error('Failed to make reminder call:', error);
    }
};