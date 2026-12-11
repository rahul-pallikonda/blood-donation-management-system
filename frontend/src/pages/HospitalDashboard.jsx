import { useState, useEffect } from 'react';
import axios from 'axios';
import { useNavigate } from 'react-router-dom';

const HospitalDashboard = () => {
  // --- 1. INITIAL SETUP & STATE ---
  const navigate = useNavigate();
  const userString = localStorage.getItem('user');
  const user = userString ? JSON.parse(userString) : null;

  // Search & Bank Request States
  const [searchGroup, setSearchGroup] = useState('');
  const [results, setResults] = useState([]);
  const [hasSearched, setHasSearched] = useState(false);
  const [message, setMessage] = useState('');
  const [myRequests, setMyRequests] = useState([]);
  
  // Emergency Broadcast States
  const [urgentGroup, setUrgentGroup] = useState('');
  const [respondingDonors, setRespondingDonors] = useState([]);
  
  // Donor Verification States
  const [donorEmail, setDonorEmail] = useState('');
  const [foundDonor, setFoundDonor] = useState(null);

  // Helper: Format Date
  const formatDate = (dateString) => {
    if (!dateString) return 'N/A';
    const options = { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' };
    return new Date(dateString).toLocaleDateString(undefined, options);
  };

  // --- 2. SECURITY & DATA FETCHING ---
  useEffect(() => {
    // Security Check: Kick out anyone who isn't a logged-in Hospital
    if (!user || user.role !== 'hospital') {
      navigate('/login');
      return;
    }
    fetchMyRequests();
    fetchRespondingDonors();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user, navigate]);

  // --- 3. API FUNCTIONS: FETCHING ---
  const fetchMyRequests = async () => {
    try {
      const response = await axios.get(`http://localhost:5000/api/hospital-requests/${user.id}`);
      setMyRequests(response.data);
    } catch (error) { console.error("Error fetching requests:", error); }
  };

  const fetchRespondingDonors = async () => {
    try {
      const response = await axios.get(`http://localhost:5000/api/hospital-urgent-responses/${user.id}`);
      setRespondingDonors(response.data);
    } catch (error) { console.error("Error fetching responding donors:", error); }
  };

  // --- 4. API FUNCTIONS: BLOOD BANK SEARCH & REQUEST ---
  const handleSearch = async (e) => {
    e.preventDefault();
    setMessage('');
    try {
      const response = await axios.get(`http://localhost:5000/api/search-blood?blood_group=${encodeURIComponent(searchGroup)}`);
      setResults(response.data);
      setHasSearched(true);
    } catch (error) { setMessage("Failed to search for blood."); }
  };

  const handleRequestBlood = async (bloodBankId, bloodBankName, availableUnits) => {
    const unitsRequested = window.prompt(`How many units of ${searchGroup} do you need from ${bloodBankName}?`);
    if (!unitsRequested) return;
    
    const requestedAmount = parseInt(unitsRequested);
    if (requestedAmount <= 0 || isNaN(requestedAmount) || requestedAmount > availableUnits) {
      return alert("Invalid amount!");
    }

    try {
      const response = await axios.post('http://localhost:5000/api/request-blood', {
        hospital_id: user.id, blood_bank_id: bloodBankId, blood_group: searchGroup, units: requestedAmount
      });
      alert(response.data.message);
      fetchMyRequests(); // Refresh table
    } catch (error) { alert("Failed to send request."); }
  };

  const handleReceiveBlood = async (requestId, bloodBankId, bloodGroup, units) => {
    if (!window.confirm(`Mark ${units} units as received from the Blood Bank?`)) return;
    try {
      const response = await axios.put(`http://localhost:5000/api/requests/${requestId}/receive`, {
        blood_bank_id: bloodBankId, blood_group: bloodGroup, units: units
      });
      alert(response.data.message);
      fetchMyRequests(); // Refresh table
    } catch (error) { alert("Failed to update status."); }
  };

  // --- 5. API FUNCTIONS: URGENT DONOR BROADCASTS ---
  const handleUrgentBroadcast = async (e) => {
    e.preventDefault();
    try {
      const response = await axios.post('http://localhost:5000/api/urgent-requests', {
        hospital_id: user.id, blood_group: urgentGroup, units: 1
      });
      alert(response.data.message);
      setUrgentGroup('');
    } catch (error) { alert("Error: " + (error.response?.data?.error || error.message)); }
  };

  const handleDonorArrived = async (requestId, donorName) => {
    if (!window.confirm(`Has ${donorName} arrived at the hospital?`)) return;
    try {
      const response = await axios.put(`http://localhost:5000/api/urgent-requests/${requestId}/complete`);
      alert(response.data.message);
      fetchRespondingDonors(); // Refresh table
    } catch (error) { alert("Failed to update status."); }
  };

  // --- 6. API FUNCTIONS: DONOR VERIFICATION ---
  const handleSearchDonor = async (e) => {
    e.preventDefault();
    setFoundDonor(null);
    try {
      const response = await axios.get(`http://localhost:5000/api/donors/search?email=${donorEmail}`);
      setFoundDonor(response.data);
    } catch (error) { alert(error.response?.data?.error || "Donor not found."); }
  };

  const handleVerifyDonor = async () => {
    try {
      const response = await axios.put(`http://localhost:5000/api/donors/${foundDonor.id}/verify`);
      alert(response.data.message);
      setFoundDonor({ ...foundDonor, is_verified: 1 });
    } catch (error) { alert("Failed to verify donor."); }
  };

  // --- 7. UI RENDERING ---
  return (
    <div className="container mt-4 mb-5">
      
      {/* HEADER */}
      <div className="d-flex justify-content-between align-items-center mb-4">
        <h3 className="text-danger fw-bold m-0">🏥 Hospital Control Panel</h3>
        <span className="badge bg-danger fs-6 shadow-sm">{user?.name}</span>
      </div>

      <div className="row mb-4 g-4">
        
        {/* --- LEFT COL: SEARCH BLOOD BANKS --- */}
        <div className="col-md-7">
          <div className="card shadow-sm border-0 border-top border-danger border-4 h-100" style={{ borderRadius: '10px' }}>
            <div className="card-body p-4">
              <h5 className="fw-bold text-dark mb-3">Search Blood Banks</h5>
              <hr className="text-muted" />
              
              <form onSubmit={handleSearch} className="d-flex gap-3 align-items-end mb-4">
                <div className="flex-grow-1">
                  <select className="form-select" value={searchGroup} onChange={(e) => setSearchGroup(e.target.value)} required>
                    <option value="">Choose Blood Group...</option>
                    <option value="A+">A+</option><option value="A-">A-</option>
                    <option value="B+">B+</option><option value="B-">B-</option>
                    <option value="O+">O+</option><option value="O-">O-</option>
                    <option value="AB+">AB+</option><option value="AB-">AB-</option>
                  </select>
                </div>
                <button type="submit" className="btn btn-danger px-4 fw-bold shadow-sm">🔍 Search</button>
              </form>
              
              {hasSearched && (
                <div className="table-responsive">
                  {results.length === 0 ? (
                    <div className="alert alert-warning border-0 shadow-sm m-0">No Blood Banks currently have {searchGroup}.</div>
                  ) : (
                    <table className="table table-hover table-bordered text-center align-middle m-0">
                      <thead className="table-danger">
                        <tr><th>Blood Bank</th><th>Available</th><th>Action</th></tr>
                      </thead>
                      <tbody>
                        {results.map((bank) => (
                          <tr key={bank.blood_bank_id}>
                            <td className="fw-bold">{bank.name}</td>
                            <td><span className="badge bg-success fs-6 shadow-sm">{bank.units} Units</span></td>
                            <td>
                              <button onClick={() => handleRequestBlood(bank.blood_bank_id, bank.name, bank.units)} className="btn btn-sm btn-danger fw-bold shadow-sm">
                                Request
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>

        {/* --- RIGHT COL: VERIFY DONOR --- */}
        <div className="col-md-5">
          <div className="card shadow-sm border-0 border-top border-success border-4 h-100" style={{ borderRadius: '10px' }}>
            <div className="card-body p-4">
              <h5 className="text-success fw-bold mb-3">✅ Verify a Donor</h5>
              <hr className="text-muted" />
              <p className="small text-muted mb-3">Search by email after a successful donation to verify their profile.</p>
              
              <form onSubmit={handleSearchDonor} className="d-flex gap-2 mb-4">
                <input type="email" className="form-control" placeholder="donor@email.com" value={donorEmail} onChange={(e) => setDonorEmail(e.target.value)} required />
                <button type="submit" className="btn btn-success fw-bold shadow-sm">Search</button>
              </form>
              
              {foundDonor && (
                <div className="p-3 border rounded bg-light text-center shadow-sm">
                  <h5 className="m-0 fw-bold">{foundDonor.name}</h5>
                  <p className="m-0 text-danger fw-bold fs-5 mt-1">{foundDonor.blood_group}</p>
                  <p className="small text-muted mb-2">{foundDonor.phone}</p>
                  
                  {foundDonor.is_verified ? (
                    <span className="badge bg-success fs-6 shadow-sm mt-1">Already Verified</span>
                  ) : (
                    <button onClick={handleVerifyDonor} className="btn btn-sm btn-primary fw-bold mt-2 shadow-sm">
                      Mark as Verified
                    </button>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* --- SECTION: MY BANK REQUESTS --- */}
      <div className="card shadow-sm border-0 border-top border-info border-4 mb-4" style={{ borderRadius: '10px' }}>
        <div className="card-body p-4">
          <h5 className="fw-bold text-info text-dark mb-3">📋 My Blood Bank Requests</h5>
          <hr className="text-muted mb-3" />
          
          {myRequests.length === 0 ? (
            <p className="text-muted m-0">You have no active requests with any Blood Banks.</p>
          ) : (
            <div className="table-responsive border rounded">
              <table className="table table-hover align-middle text-center m-0">
                <thead className="table-info">
                  <tr><th>Date & Time</th><th>Blood Bank</th><th>Blood Group</th><th>Units</th><th>Status</th><th>Action</th></tr>
                </thead>
                <tbody>
                  {myRequests.map((req) => (
                    <tr key={req.id}>
                      <td><small className="text-muted fw-medium">{formatDate(req.created_at)}</small></td>
                      <td className="fw-bold">{req.bank_name}</td>
                      <td><span className="badge bg-danger fs-6 shadow-sm">{req.requested_blood_group}</span></td>
                      <td className="fw-bold fs-5">{req.units_needed}</td>
                      <td>
                        <span className={`badge ${req.status === 'pending' ? 'bg-secondary' : req.status === 'accepted' ? 'bg-warning text-dark' : 'bg-success'} shadow-sm`}>
                          {req.status.toUpperCase()}
                        </span>
                      </td>
                      <td>
                        {req.status === 'accepted' ? (
                          <button onClick={() => handleReceiveBlood(req.id, req.assigned_to_id, req.requested_blood_group, req.units_needed)} className="btn btn-sm btn-success fw-bold shadow-sm">
                            Mark as Received
                          </button>
                        ) : (
                          <span className="text-muted fw-bold" style={{ fontSize: '0.85em' }}>
                            {req.status === 'received' ? 'Completed' : 'Waiting for Bank'}
                          </span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      {/* --- SECTION: BROADCAST URGENT REQUEST --- */}
      <div className="card shadow-sm border-0 border-top border-warning border-4 mb-4" style={{ borderRadius: '10px' }}>
        <div className="card-body p-4">
          <h5 className="text-warning text-dark fw-bold mb-3" style={{ color: '#d39e00' }}>🚨 Broadcast Urgent Request to Donors</h5>
          <hr className="text-muted mb-3" />
          <p className="text-muted small mb-3">This will instantly alert all registered, medically compatible donors within 5km via their dashboard and Email.</p>
          
          <form onSubmit={handleUrgentBroadcast} className="d-flex gap-3 align-items-end">
            <div className="flex-grow-1" style={{ maxWidth: '300px' }}>
              <label className="form-label small fw-bold text-muted">NEEDED BLOOD GROUP</label>
              <select className="form-select" value={urgentGroup} onChange={(e) => setUrgentGroup(e.target.value)} required>
                <option value="">Select Group...</option>
                <option value="A+">A+</option><option value="A-">A-</option>
                <option value="B+">B+</option><option value="B-">B-</option>
                <option value="O+">O+</option><option value="O-">O-</option>
                <option value="AB+">AB+</option><option value="AB-">AB-</option>
              </select>
            </div>
            <button type="submit" className="btn btn-warning fw-bold px-5 shadow-sm text-dark">Broadcast Now</button>
          </form>
        </div>
      </div>

      {/* --- SECTION: RESPONDING DONORS --- */}
      <div className="card shadow-sm border-0 border-top border-success border-4 mb-4" style={{ borderRadius: '10px' }}>
        <div className="card-body p-4">
          <div className="d-flex justify-content-between align-items-center mb-3">
            <h5 className="text-success fw-bold m-0">🚑 Donors Responding to Broadcasts</h5>
            <button onClick={fetchRespondingDonors} className="btn btn-sm btn-outline-success fw-bold">🔄 Refresh List</button>
          </div>
          <hr className="text-muted mb-3" />
          
          {respondingDonors.length === 0 ? (
            <p className="text-muted small m-0">No donors have accepted your urgent broadcasts yet.</p>
          ) : (
            <div className="table-responsive border rounded">
              <table className="table table-hover align-middle text-center m-0">
                <thead className="table-success">
                  <tr><th>Time Accepted</th><th>Donor Name</th><th>Blood Group</th><th>Phone Number</th><th>Status</th><th>Action</th></tr>
                </thead>
                <tbody>
                  {respondingDonors.map((donor) => (
                    <tr key={donor.id}>
                      <td><small className="text-muted fw-medium">{formatDate(donor.created_at)}</small></td>
                      <td className="fw-bold">{donor.donor_name}</td>
                      <td><span className="badge bg-danger fs-6 shadow-sm">{donor.blood_group}</span></td>
                      <td className="fw-bold">{donor.donor_phone}</td>
                      <td>
                        {donor.status === 'on_the_way' ? (
                          <span className="badge bg-warning text-dark shadow-sm animate__animated animate__pulse animate__infinite">On the way!</span>
                        ) : (
                          <span className="badge bg-success shadow-sm">Arrived</span>
                        )}
                      </td>
                      <td>
                        {donor.status === 'on_the_way' ? (
                          <button onClick={() => handleDonorArrived(donor.id, donor.donor_name)} className="btn btn-sm btn-primary fw-bold shadow-sm">
                            Mark Arrived
                          </button>
                        ) : (
                          <span className="text-muted small fw-bold">Completed</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

    </div>
  );
};

export default HospitalDashboard;