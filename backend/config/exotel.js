// backend/config/exotel.js
import axios from 'axios';

const EXOTEL_SID = process.env.EXOTEL_SID;
const EXOTEL_API_KEY = process.env.EXOTEL_API_KEY;
const EXOTEL_API_TOKEN = process.env.EXOTEL_API_TOKEN;
const EXOTEL_SUBDOMAIN = process.env.EXOTEL_SUBDOMAIN;

const exotelClient = axios.create({
    baseURL: `https://${EXOTEL_API_KEY}:${EXOTEL_API_TOKEN}@api.exotel.com/v1/Accounts/${EXOTEL_SID}`,
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' }
});

export default exotelClient;