"use client";

import { useState } from "react";
import PhoneInput from "react-phone-input-2";
import "react-phone-input-2/lib/style.css";
import { FaUser, FaMapMarkerAlt, FaUsers } from "react-icons/fa";

export default function RequestPage() {
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [terminal, setTerminal] = useState("");
  const [passengers, setPassengers] = useState("");
  const [confirmed, setConfirmed] = useState(false);
  const [message, setMessage] = useState("");

  // Normalize phone number for database storage
  function normalizePhone(phoneWithCode: string) {
    let cleaned = phoneWithCode.replace(/[\s()-]/g, "");
    const match = cleaned.match(/^(\+\d{1,3})(\d+)$/);
    if (!match) return cleaned;
    const countryCode = match[1];
    let localNumber = match[2];
    if (localNumber.startsWith("0")) localNumber = localNumber.substring(1);
    return countryCode + localNumber;
  }

  async function submitRequest() {
    if (!name || !phone || !terminal || !passengers || !confirmed) {
      setMessage("Please complete all required fields and confirm arrival.");
      return;
    }

    try {
      const normalizedPhone = normalizePhone(phone);

      const res = await fetch("/api/request", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name,
          phone: normalizedPhone,
          terminal,
          passengers,
        }),
      });

      const data = await res.json();

      if (!res.ok) {
        setMessage("Error sending request: " + data.error);
        return;
      }

      setMessage("Request sent successfully!");
      setName("");
      setPhone("");
      setTerminal("");
      setPassengers("");
      setConfirmed(false);
    } catch (err) {
      setMessage("Error sending request: " + err);
    }
  }

  return (
    <main className="min-h-screen flex flex-col items-center justify-center bg-gray-50 relative">
      {/* Background image */}
      <div
        className="absolute inset-0 bg-cover bg-center opacity-20"
        style={{ backgroundImage: "url('/sydney-airport-bg.jpg')" }}
      ></div>

      {/* Form Card */}
      <div className="relative z-10 w-full max-w-md p-6 bg-white rounded shadow-md flex flex-col gap-4">
        {/* Logo */}
        <img
          src="/yesdrive-logo.png"
          alt="YesDrive Logo"
          className="w-48 mx-auto mb-4"
        />

        {/* Heading */}
        <h1 className="text-3xl font-bold text-black text-center mb-2">
          Sydney Airport Shuttle On Demand
        </h1>
        <p className="text-center text-gray-800 mb-6">
          Service Hours: MON - FRI 07:00 AM to 08:00 PM | SAT - SUN 08:00 AM to
          04:00 PM
        </p>

        {/* Full Name */}
        <label className="font-semibold text-black">Full Name*</label>
        <div className="flex items-center gap-2 border rounded p-2 focus-within:ring-2 focus-within:ring-blue-400">
          <FaUser className="text-gray-600" />
          <input
            type="text"
            placeholder="Please enter your name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="w-full focus:outline-none text-black"
          />
        </div>
        <p className="text-sm text-gray-500">Enter a first name.</p>

        {/* Phone Number */}
        <label className="font-semibold text-black">Phone Number*</label>
        <PhoneInput
          country={"au"}
          value={phone}
          onChange={setPhone}
          enableSearch
          placeholder="Enter phone number"
          preferredCountries={["au"]}
          inputProps={{ name: "phone", required: true, autoFocus: false }}
          buttonClass="border rounded-l p-2 text-black font-medium hover:bg-gray-100 focus:outline-none focus:ring-2 focus:ring-blue-400"
          dropdownClass="text-black text-base max-h-60 overflow-y-auto"
          inputClass="w-full border p-2 rounded-r focus:outline-none focus:ring-2 focus:ring-blue-400 text-black"
          searchClass="text-black"
        />
        <p className="text-sm text-gray-500">
          Enter your phone number including country code.
        </p>

        {/* Pick-up Location */}
        <label className="font-semibold text-black">Pick-up Location*</label>
        <div className="flex items-center gap-2 border rounded p-2 focus-within:ring-2 focus-within:ring-blue-400">
          <FaMapMarkerAlt className="text-gray-600" />
          <select
            value={terminal}
            onChange={(e) => setTerminal(e.target.value)}
            className="w-full focus:outline-none text-black bg-white"
          >
            <option value="">Choose Airport Location</option>
            <option value="T1">Terminal 1</option>
            <option value="T2">Terminal 2</option>
            <option value="T3">Terminal 3</option>
            <option value="T4">Terminal 4</option>
          </select>
        </div>
        <p className="text-sm text-gray-500">Choose an option.</p>

        {/* Passengers */}
        <label className="font-semibold text-black">Passengers*</label>
        <div className="flex items-center gap-2 border rounded p-2 focus-within:ring-2 focus-within:ring-blue-400">
          <FaUsers className="text-gray-600" />
          <input
            type="number"
            placeholder="Number of travelers"
            value={passengers}
            onChange={(e) => setPassengers(e.target.value)}
            className="w-full focus:outline-none text-black"
            min={1}
          />
        </div>
        <p className="text-sm text-gray-500">Choose an option.</p>

        {/* Checkbox */}
        <label className="flex items-start gap-2 mt-2 text-black">
          <input
            type="checkbox"
            checked={confirmed}
            onChange={(e) => setConfirmed(e.target.checked)}
            className="w-4 h-4 mt-1"
          />
          <span>
            I confirm that I have arrived at Perth Airport and am in the
            designated pick-up area.*
          </span>
        </label>

        {/* Submit Button */}
        <button
          onClick={submitRequest}
          className="bg-blue-600 text-white p-3 rounded mt-4 hover:bg-blue-700 transition-colors"
        >
          Request
        </button>

        {/* Status Message */}
        {message && (
          <p
            className={`text-center mt-2 ${
              message.includes("success") ? "text-green-600" : "text-red-600"
            }`}
          >
            {message}
          </p>
        )}
      </div>
    </main>
  );
}