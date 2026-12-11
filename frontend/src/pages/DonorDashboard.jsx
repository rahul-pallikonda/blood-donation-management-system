import { useState, useEffect } from 'react';
import axios from 'axios';
import { useNavigate } from 'react-router-dom';

const DonorDashboard = () => {
    // --- 1. INITIAL SETUP & STATE ---
    const navigate = useNavigate();
    const userString = localStorage.getItem('user');
    const user = userString ? JSON.parse(userString) : null;

    const [profile, setProfile] = useState(null);
    const [liveRequests, setLiveRequests] = useState([]);

    // --- 2. SECURITY & DATA FETCHING ---
    useEffect(() => {
        // Security Check: Kick out anyone who isn't a logged-in Donor
        if (!user || user.role !== 'donor') {
            navigate('/login');
            return;
        }

        fetchProfile();
        fetchRequests();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [user, navigate]);

    // --- 3. API & LOGIC FUNCTIONS ---
    const fetchProfile = async () => {
        try {
            const response = await axios.get(`http://localhost:5000/api/users/${user.id}`);
            setProfile(response.data);
        } catch (error) {
            console.error("Error fetching profile:", error);
        }
    };

    const fetchRequests = async () => {
        try {
            const response = await axios.get(`http://localhost:5000/api/urgent-requests/${user.id}`);
            setLiveRequests(response.data);
        } catch (error) {
            console.error("Error fetching requests:", error);
        }
    };

    const handleNavigate = async (requestId, hospitalAddress) => {
        try {
            await axios.post(`http://localhost:5000/api/urgent-requests/${requestId}/accept`, { donor_id: user.id });
            // Open Google Maps to guide the donor!
            const mapUrl = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(hospitalAddress)}`;
            window.open(mapUrl, '_blank');
            fetchRequests(); // Refresh the list so it disappears from their screen
        } catch (error) {
            alert(error.response?.data?.message || error.response?.data?.error || "Error accepting request.");
        }
    };

    // --- 4. HELPER FUNCTIONS ---
    const formatDate = (dateString) => {
        if (!dateString) return 'N/A';
        const options = { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' };
        return new Date(dateString).toLocaleDateString(undefined, options);
    };

    const canDonate = (donorBlood, requestedBlood) => {
        if (!donorBlood || !requestedBlood) return false;
        const compatibilityChart = {
            'O-': ['O-', 'O+', 'A-', 'A+', 'B-', 'B+', 'AB-', 'AB+'],
            'O+': ['O+', 'A+', 'B+', 'AB+'],
            'A-': ['A-', 'A+', 'AB-', 'AB+'],
            'A+': ['A+', 'AB+'],
            'B-': ['B-', 'B+', 'AB-', 'AB+'],
            'B+': ['B+', 'AB+'],
            'AB-': ['AB-', 'AB+'],
            'AB+': ['AB+']
        };
        return compatibilityChart[donorBlood]?.includes(requestedBlood);
    };

    // Automatically filter the requests so the donor ONLY sees what they can safely donate to
    const compatibleRequests = liveRequests.filter(req => canDonate(profile?.blood_group, req.requested_blood_group));

    // --- 5. UI RENDERING ---
    return (
        <div className="container mt-4 mb-5" style={{ maxWidth: '650px' }}>

            {/* --- DONOR ID CARD --- */}
            <div className="card shadow-sm border-0 mb-4" style={{ borderRadius: '15px', backgroundColor: '#f8fff9' }}>
                <div className="card-body text-center p-4">
                    <h5 className="text-success fw-bold mb-2">🩸 Donor ID Card</h5>
                    <hr className="text-success my-2 mx-auto" style={{ width: '50px', borderTopWidth: '3px' }} />
                    <h2 className="mt-3 fw-bold">{profile?.name || user?.name}</h2>

                    <div className="d-flex justify-content-center align-items-center gap-4 mt-4">
                        <div className="p-3 bg-danger text-white rounded-circle shadow-sm d-flex justify-content-center align-items-center" style={{ width: '80px', height: '80px' }}>
                            <h2 className="m-0 fw-bold">{profile?.blood_group || 'N/A'}</h2>
                        </div>

                        <div className="text-start">
                            {profile?.is_verified ? (
                                <span className="badge bg-success mb-2 fs-6 shadow-sm">✅ Verified Donor</span>
                            ) : (
                                <span className="badge bg-secondary mb-2 fs-6 shadow-sm">⏳ Not Verified</span>
                            )}
                            <p className="text-muted m-0 lh-sm" style={{ fontSize: '0.9em' }}>
                                Hospitals can verify you<br />after your first donation.
                            </p>
                        </div>
                    </div>
                </div>
            </div>

            {/* --- LIVE URGENT REQUESTS --- */}
            <div className="d-flex justify-content-between align-items-center mb-3 mt-5">
                <h5 className="text-danger fw-bold m-0">🚨 Compatible Urgent Requests</h5>
                <span className="badge bg-danger rounded-pill shadow-sm">{compatibleRequests.length} Active</span>
            </div>

            {compatibleRequests.length === 0 ? (
                <div className="alert alert-light border shadow-sm text-center text-muted p-4" style={{ borderRadius: '10px' }}>
                    No urgent requests for your blood type within 5km at the moment.<br />You are a hero in waiting!
                </div>
            ) : (
                compatibleRequests.map((req) => (
                    <div key={req.id} className="card shadow-sm border-0 border-start border-danger border-4 mb-3" style={{ borderRadius: '10px' }}>
                        <div className="card-body p-4">
                            <div className="d-flex justify-content-between align-items-start mb-3">
                                <div>
                                    <h5 className="fw-bold text-dark m-0">{req.hospital_name}</h5>
                                    <small className="text-muted d-block mb-3">{req.hospital_address}</small>

                                    <div className="d-flex gap-2 flex-wrap">
                                        <span className="badge bg-dark shadow-sm">
                                            📍 {req.distance ? Number(req.distance).toFixed(1) : '?'} km away
                                        </span>
                                        <span className="badge bg-light text-dark border shadow-sm">
                                            🕒 Requested: {formatDate(req.created_at)}
                                        </span>
                                    </div>
                                </div>

                                <div className="text-end">
                                    <span className="badge bg-danger fs-6 shadow-sm">{req.requested_blood_group} Needed</span>
                                </div>
                            </div>

                            <div className="alert alert-danger bg-opacity-10 border-0 small mt-3 mb-3 text-danger fw-bold">
                                You are a medical match! Please navigate to the hospital immediately if you are eligible to donate today.
                            </div>

                            <button
                                onClick={() => handleNavigate(req.id, req.hospital_address)}
                                className="btn btn-outline-danger w-100 fw-bold d-flex justify-content-center align-items-center gap-2 shadow-sm"
                            >
                                <span>📍</span> Accept Request & Navigate
                            </button>
                        </div>
                    </div>
                ))
            )}

            {/* --- UPCOMING CAMPS --- */}
            <h5 className="text-primary fw-bold mb-3 mt-5">⛺ Upcoming Donation Camps</h5>
            <div className="card shadow-sm border-0 border-start border-primary border-4 mb-3" style={{ borderRadius: '10px' }}>
                <div className="card-body p-4">
                    <div className="d-flex justify-content-between align-items-start">
                        <div>
                            <h6 className="fw-bold text-dark m-0">Red Cross Mega Camp</h6>
                            <small className="text-muted">Gachibowli Stadium • Tomorrow, 9 AM</small>
                        </div>
                    </div>
                    <button className="btn btn-sm btn-primary w-100 fw-bold mt-3 shadow-sm">Register for Camp</button>
                </div>
            </div>

        </div>
    );
};

export default DonorDashboard;