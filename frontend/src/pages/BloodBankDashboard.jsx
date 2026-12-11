import { useState, useEffect } from 'react';
import axios from 'axios';
import { useNavigate } from 'react-router-dom';

const BloodBankDashboard = () => {
  // --- 1. INITIAL SETUP & STATE ---
  const navigate = useNavigate();
  const userString = localStorage.getItem('user');
  const user = userString ? JSON.parse(userString) : null;

  // Data States
  const [summary, setSummary] = useState([]);
  const [batches, setBatches] = useState([]);
  const [requests, setRequests] = useState([]);
  
  // Form States
  const [bloodGroup, setBloodGroup] = useState('');
  const [units, setUnits] = useState('');
  const [collectionDate, setCollectionDate] = useState('');
  const [expiryDate, setExpiryDate] = useState('');
  const [message, setMessage] = useState('');

  
  const formatDate = (dateString) => {
    if (!dateString) return 'N/A';
    const options = { year: 'numeric', month: 'short', day: 'numeric' };
    return new Date(dateString).toLocaleDateString(undefined, options);
  };

  // --- 2. SECURITY & DATA FETCHING ---
  useEffect(() => {
    // Security Check: Kick out anyone who isn't a logged-in Blood Bank
    if (!user || user.role !== 'blood_bank') {
      navigate('/login');
      return;
    }
    fetchInventoryData();
    fetchRequests();
  }, [user, navigate]);

  // --- 3. API FUNCTIONS ---
  const fetchInventoryData = async () => {
    try {
      const summaryRes = await axios.get(`http://localhost:5000/api/inventory/summary/${user.id}`);
      setSummary(summaryRes.data);

      const batchesRes = await axios.get(`http://localhost:5000/api/inventory/batches/${user.id}`);
      setBatches(batchesRes.data);
    } catch (error) { 
      console.error("Error fetching inventory:", error); 
    }
  };

  const fetchRequests = async () => {
    try {
      const response = await axios.get(`http://localhost:5000/api/requests/${user.id}`);
      setRequests(response.data);
    } catch (error) { 
      console.error("Error fetching requests:", error); 
    }
  };

  const handleAddBatch = async (e) => {
    e.preventDefault();
    try {
      const response = await axios.post('http://localhost:5000/api/inventory/add', {
        blood_bank_id: user.id,
        blood_group: bloodGroup,
        units: parseInt(units),
        collection_date: collectionDate,
        expiry_date: expiryDate
      });
      
      setMessage(response.data.message);
      
      // Clear the form
      setBloodGroup(''); 
      setUnits(''); 
      setCollectionDate(''); 
      setExpiryDate('');
      
      // Refresh the UI
      fetchInventoryData(); 
      setTimeout(() => setMessage(''), 3000);
    } catch (error) { 
      setMessage("Failed to add blood batch."); 
    }
  };

  const handleAcceptRequest = async (requestId) => {
    try {
      await axios.put(`http://localhost:5000/api/requests/${requestId}/status`, { status: 'accepted' });
      alert("Request Accepted successfully!");
      fetchRequests();
    } catch (error) { 
      alert("Failed to accept request."); 
    }
  };

  // --- 4. UI RENDERING ---
  return (
    <div className="container mt-4 mb-5">
      
      {/* Header */}
      <div className="d-flex justify-content-between align-items-center mb-4">
        <h3 className="text-primary fw-bold m-0">🏦 Blood Bank Control Panel</h3>
        <span className="badge bg-primary fs-6 shadow-sm">{user?.name}</span>
      </div>

      <div className="row mb-4 g-4">
        
        {/* --- LEFT COLUMN: ADD BLOOD FORM --- */}
        <div className="col-md-4">
          <div className="card shadow-sm border-0 border-top border-primary border-4 h-100" style={{ borderRadius: '10px' }}>
            <div className="card-body p-4">
              <h5 className="fw-bold text-secondary mb-3">Add New Blood Batch</h5>
              <hr className="text-muted" />
              
              {message && <div className="alert alert-success py-2 shadow-sm">{message}</div>}
              
              <form onSubmit={handleAddBatch}>
                <div className="mb-3">
                  <label className="form-label text-muted fw-bold small">BLOOD TYPE</label>
                  <select className="form-select" value={bloodGroup} onChange={(e) => setBloodGroup(e.target.value)} required>
                    <option value="">Select...</option>
                    <option value="A+">A+</option><option value="A-">A-</option>
                    <option value="B+">B+</option><option value="B-">B-</option>
                    <option value="O+">O+</option><option value="O-">O-</option>
                    <option value="AB+">AB+</option><option value="AB-">AB-</option>
                  </select>
                </div>
                <div className="mb-3">
                  <label className="form-label text-muted fw-bold small">UNITS COLLECTED</label>
                  <input type="number" className="form-control" value={units} onChange={(e) => setUnits(e.target.value)} min="1" required />
                </div>
                <div className="mb-3">
                  <label className="form-label text-muted fw-bold small">COLLECTION DATE</label>
                  <input type="date" className="form-control" value={collectionDate} onChange={(e) => setCollectionDate(e.target.value)} required />
                </div>
                <div className="mb-4">
                  <label className="form-label text-muted fw-bold small">EXPIRY DATE</label>
                  <input type="date" className="form-control" value={expiryDate} onChange={(e) => setExpiryDate(e.target.value)} required />
                </div>
                <button type="submit" className="btn btn-primary w-100 fw-bold shadow-sm">Save Batch</button>
              </form>
            </div>
          </div>
        </div>

        {/* --- RIGHT COLUMN: INVENTORY TABLES --- */}
        <div className="col-md-8 d-flex flex-column gap-4">

          {/* TABLE 1: SAFE SUMMARY */}
          <div className="card shadow-sm border-0 border-top border-success border-4" style={{ borderRadius: '10px' }}>
            <div className="card-body p-4">
              <h5 className="fw-bold text-success mb-3">✅ Total Available Safe Blood (Expired Subtracted)</h5>
              <hr className="text-muted mb-3" />
              
              {summary.length === 0 ? (
                <p className="text-muted small m-0">No safe blood available.</p>
              ) : (
                <div className="table-responsive">
                  <table className="table table-hover align-middle text-center m-0 border">
                    <thead className="table-success">
                      <tr><th>Blood Group</th><th>Total Safe Units Available</th></tr>
                    </thead>
                    <tbody>
                      {summary.map((item, index) => (
                        <tr key={index}>
                          <td><span className="badge bg-danger fs-6 shadow-sm">{item.blood_group}</span></td>
                          <td className="fw-bold fs-5 text-success">{item.total_active_units} Units</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>

          {/* TABLE 2: BATCH TRACKER */}
          <div className="card shadow-sm border-0 border-top border-secondary border-4" style={{ borderRadius: '10px' }}>
            <div className="card-body p-4">
              <h5 className="fw-bold text-secondary mb-3">📦 Detailed Batch History</h5>
              <hr className="text-muted mb-3" />
              
              {batches.length === 0 ? (
                <p className="text-muted small m-0">No batches recorded.</p>
              ) : (
                <div className="table-responsive border" style={{ maxHeight: '300px', overflowY: 'auto' }}>
                  <table className="table table-hover align-middle text-center m-0">
                    <thead className="table-secondary sticky-top">
                      <tr><th>Batch ID</th><th>Group</th><th>Units</th><th>Collected</th><th>Status / Expiry</th></tr>
                    </thead>
                    <tbody>
                      {batches.map((batch) => {
                        const isExpired = new Date(batch.expiry_date) < new Date();
                        return (
                          <tr key={batch.id} className={isExpired ? "table-danger text-muted" : ""}>
                            <td className="small text-muted">#{batch.id}</td>
                            <td><span className={`badge ${isExpired ? 'bg-secondary' : 'bg-danger'} shadow-sm`}>{batch.blood_group}</span></td>
                            <td className={`fw-bold ${isExpired ? 'text-decoration-line-through' : ''}`}>{batch.units}</td>
                            <td className="small">{formatDate(batch.collection_date)}</td>
                            <td>
                              {isExpired ? (
                                <span className="badge bg-danger shadow-sm">⚠️ EXPIRED</span>
                              ) : (
                                <span className="badge bg-light text-dark border">{formatDate(batch.expiry_date)}</span>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>

        </div>
      </div>

      {/* --- BOTTOM ROW: INCOMING REQUESTS TABLE --- */}
      <div className="card shadow-sm border-0 border-top border-warning border-4" style={{ borderRadius: '10px' }}>
        <div className="card-body p-4">
          <h5 className="fw-bold text-warning mb-3" style={{ color: '#d39e00' }}>🚨 Incoming Hospital Requests</h5>
          <hr className="text-muted mb-3" />
          
          {requests.length === 0 ? (
            <p className="text-muted m-0">No pending requests from hospitals.</p>
          ) : (
            <div className="table-responsive border">
              <table className="table table-hover align-middle text-center m-0">
                <thead className="table-warning">
                  <tr><th>Hospital Name</th><th>Phone</th><th>Blood Group</th><th>Units Needed</th><th>Status</th><th>Action</th></tr>
                </thead>
                <tbody>
                  {requests.map((req) => (
                    <tr key={req.id}>
                      <td className="fw-bold">{req.hospital_name}</td>
                      <td>{req.hospital_phone}</td>
                      <td><span className="badge bg-danger fs-6 shadow-sm">{req.requested_blood_group}</span></td>
                      <td className="fw-bold fs-5">{req.units_needed}</td>
                      <td>
                        <span className={`badge ${req.status === 'pending' ? 'bg-secondary' : 'bg-success'} shadow-sm`}>
                          {req.status.toUpperCase()}
                        </span>
                      </td>
                      <td>
                        {req.status === 'pending' ? (
                          <button onClick={() => handleAcceptRequest(req.id)} className="btn btn-sm btn-success fw-bold shadow-sm">
                            Accept Request
                          </button>
                        ) : (
                          <button className="btn btn-sm btn-outline-secondary" disabled>Accepted</button>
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

export default BloodBankDashboard;