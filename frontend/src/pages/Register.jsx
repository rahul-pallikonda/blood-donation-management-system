import { useState } from 'react';
import axios from 'axios';
import { useNavigate, Link } from 'react-router-dom';
import { MapContainer, TileLayer, Marker, useMapEvents } from 'react-leaflet';
import 'leaflet/dist/leaflet.css';
import L from 'leaflet';

import icon from 'leaflet/dist/images/marker-icon.png';
import iconShadow from 'leaflet/dist/images/marker-shadow.png';
let DefaultIcon = L.icon({ iconUrl: icon, shadowUrl: iconShadow, iconAnchor: [12, 41] });
L.Marker.prototype.options.icon = DefaultIcon;

const Register = () => {
  const [formData, setFormData] = useState({
    name: '', email: '', password: '', role: 'donor', phone: '', address: '', pincode: '', blood_group: ''
  });
  const [message, setMessage] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [isLocating, setIsLocating] = useState(false);
  const [showMap, setShowMap] = useState(false);
  const [mapPosition, setMapPosition] = useState([17.3850, 78.4867]);
  const [showOtpScreen, setShowOtpScreen] = useState(false);
  const [otp, setOtp] = useState('');
  const navigate = useNavigate();

  const handleChange = (e) => setFormData({ ...formData, [e.target.name]: e.target.value });

  const fetchAddressFromCoords = async (lat, lon) => {
    try {
      const response = await axios.get(`https://nominatim.openstreetmap.org/reverse?format=json&lat=${lat}&lon=${lon}&zoom=18&addressdetails=1`);
      setFormData(prev => ({ ...prev, pincode: response.data.address.postcode || '', address: response.data.display_name || '' }));
    } catch (error) { console.error(error); }
  };

  const handleGetLocation = () => {
    if (!navigator.geolocation) return alert("Geolocation not supported!");
    setIsLocating(true);
    navigator.geolocation.getCurrentPosition((pos) => {
      setMapPosition([pos.coords.latitude, pos.coords.longitude]);
      fetchAddressFromCoords(pos.coords.latitude, pos.coords.longitude);
      setIsLocating(false);
    }, () => { alert("Location access denied."); setIsLocating(false); });
  };

  const MapClickHandler = () => {
    useMapEvents({ click: (e) => { setMapPosition([e.latlng.lat, e.latlng.lng]); fetchAddressFromCoords(e.latlng.lat, e.latlng.lng); } });
    return <Marker position={mapPosition} />;
  };

  const handleRequestOtp = async (e) => {
    e.preventDefault();
    setIsLoading(true);
    setMessage('Checking details and sending OTP...');
    try {
      const response = await axios.post('http://localhost:5000/api/send-registration-otp', { email: formData.email, phone: formData.phone });
      setMessage(response.data.message);
      setShowOtpScreen(true);
    } catch (error) { setMessage(error.response?.data?.error || "Error"); }
    finally { setIsLoading(false); }
  };

  const handleVerifyAndRegister = async (e) => {
    e.preventDefault();
    setIsLoading(true);
    setMessage('Verifying OTP and creating account...');
    try {
      // --- UPDATED: We now send latitude and longitude from the map! ---
      const response = await axios.post('http://localhost:5000/api/register', {
        ...formData,
        otp: otp,
        latitude: mapPosition[0],   // Get Latitude from the Map Pin
        longitude: mapPosition[1]   // Get Longitude from the Map Pin
      });
      setMessage(response.data.message + " Redirecting...");
      setTimeout(() => navigate('/login'), 2000);
    } catch (error) { setMessage(error.response?.data?.error || "Invalid OTP"); }
    finally { setIsLoading(false); }
  };

  return (
    <div className="container mt-5 mb-5">
      <div className="row justify-content-center">
        <div className="col-md-6">
          <div className="card shadow p-4 border-top border-danger border-4">
            <h2 className="text-center mb-4">Create an Account</h2>
            {message && <div className={`alert ${message.includes('success') ? 'alert-success' : 'alert-info'}`}>{message}</div>}

            {!showOtpScreen ? (
              <form onSubmit={handleRequestOtp}>
                <input type="text" name="name" className="form-control mb-3" placeholder="Full Name / Hospital Name" onChange={handleChange} required />
                <input type="email" name="email" className="form-control mb-3" placeholder="Email Address" onChange={handleChange} required />
                <input type="password" name="password" className="form-control mb-3" placeholder="Password" onChange={handleChange} required />
                <select name="role" className="form-select mb-3" onChange={handleChange}>
                  <option value="donor">Donor</option><option value="hospital">Hospital</option><option value="blood_bank">Blood Bank</option>
                </select>
                <input type="text" name="phone" className="form-control mb-3" placeholder="Phone Number" onChange={handleChange} required />

                <div className="d-flex justify-content-between align-items-center mb-2 mt-4">
                  <label className="fw-bold text-muted">Location Details</label>
                  <div>
                    <button type="button" onClick={() => setShowMap(!showMap)} className="btn btn-sm btn-outline-secondary me-2">{showMap ? 'Hide Map' : '🗺️ Pick on Map'}</button>
                    <button type="button" onClick={handleGetLocation} className="btn btn-sm btn-outline-primary" disabled={isLocating}>{isLocating ? '⏳...' : '📍 Auto-Detect'}</button>
                  </div>
                </div>

                {showMap && (
                  <div className="mb-3 border rounded shadow-sm p-1" style={{ height: '300px', width: '100%' }}>
                    <MapContainer center={mapPosition} zoom={13} style={{ height: '280px', width: '100%', borderRadius: '5px' }}>
                      <TileLayer url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png" />
                      <MapClickHandler />
                    </MapContainer>
                  </div>
                )}

                <textarea name="address" className="form-control mb-3" placeholder="Full Address" value={formData.address} onChange={handleChange} rows="2" required />
                <input type="text" name="pincode" className="form-control mb-3" placeholder="Pincode" value={formData.pincode} onChange={handleChange} required />
                <select name="blood_group" className="form-select mb-4" onChange={handleChange}>
                  <option value="">Select Blood Group (Optional for Hospitals)</option>
                  <option value="A+">A+</option><option value="A-">A-</option><option value="B+">B+</option><option value="B-">B-</option><option value="O+">O+</option><option value="O-">O-</option><option value="AB+">AB+</option><option value="AB-">AB-</option>
                </select>

                <div className="d-flex flex-column gap-2">
                  <button type="submit" className="btn btn-danger w-100 fs-5" disabled={isLoading}>{isLoading ? 'Sending...' : 'Verify Email & Register'}</button>
                  <Link to="/login" className="btn btn-outline-dark w-100 fs-5">Already Registered? Login here</Link>
                </div>
              </form>
            ) : (
              <form onSubmit={handleVerifyAndRegister} className="text-center py-4">
                <h5 className="mb-3">Enter the 6-digit code sent to<br /><strong>{formData.email}</strong></h5>
                <input type="text" className="form-control text-center fw-bold fs-3 mb-4 mx-auto" maxLength="6" value={otp} onChange={(e) => setOtp(e.target.value)} required style={{ letterSpacing: '15px', maxWidth: '300px' }} />
                <button type="submit" className="btn btn-success w-100 fs-5" disabled={isLoading}>{isLoading ? 'Creating Account...' : 'Confirm & Create Account'}</button>
                <button type="button" className="btn btn-link mt-3" onClick={() => setShowOtpScreen(false)}>Go back</button>
              </form>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
export default Register;