// frontend/src/components/PhoneBookingBanner.jsx
import React from 'react'
import { assets } from '../assets/assets'

const PhoneBookingBanner = () => {
    return (
        <div className='bg-blue-50 border border-blue-200 rounded-lg p-6 my-8'>
            <div className='flex items-center gap-4'>
                <img src={assets.chats_icon} className='w-12' alt="" />
                <div>
                    <h3 className='text-lg font-semibold text-gray-800'>
                        Book via Phone Call
                    </h3>
                    <p className='text-sm text-gray-600 mt-1'>
                        Don't have smartphone? Call us at <span className='font-bold text-primary'>080-4718-2634</span> to book your appointment
                    </p>
                </div>
            </div>
        </div>
    )
}

export default PhoneBookingBanner