import { useState, useEffect } from 'react';
import axios from 'axios';
import { useNavigate } from 'react-router-dom';

const AdminDashboard = () => {
    // --- 1. INITIAL SETUP & STATE ---
    const navigate = useNavigate();
    const userString = localStorage.getItem('user');
    const user = userString ? JSON.parse(userString) : null;

    const [unverifiedUsers, setUnverifiedUsers] = useState([]);

    // --- 2. SECURITY & DATA FETCHING ---
    useEffect(() => {
        // Security Check: Kick out anyone who isn't a logged-in admin
        if (!user || user.role !== 'admin') {
            navigate('/login');
            return;
        }

        // If they pass the check, fetch the data
        fetchUnverifiedUsers();
    }, [user, navigate]);

    // --- 3. API FUNCTIONS ---
    const fetchUnverifiedUsers = async () => {
        try {
            const response = await axios.get('http://localhost:5000/api/admin/unverified');
            setUnverifiedUsers(response.data);
        } catch (error) {
            console.error("Error fetching users:", error);
        }
    };

    const handleVerify = async (id, name) => {
        // Double-check before approving
        if (!window.confirm(`Are you sure you want to approve ${name}?`)) return;

        try {
            const response = await axios.put(`http://localhost:5000/api/admin/verify/${id}`);
            alert(response.data.message);
            fetchUnverifiedUsers(); // Refresh the table so the approved user vanishes
        } catch (error) {
            console.error("Verification error:", error);
            alert("Failed to verify organization.");
        }
    };

    // --- 4. UI RENDERING ---
    return (
        <div className="container mt-5 mb-5">

            {/* Header Section */}
            <div className="d-flex justify-content-between align-items-center mb-4">
                <h2 className="text-dark fw-bold">🛡️ System Admin Portal</h2>
                <span className="badge bg-dark fs-6 shadow-sm">Logged in as {user?.name}</span>
            </div>

            {/* Main Content Card */}
            <div className="card shadow-sm border-0 border-top border-dark border-4" style={{ borderRadius: '10px' }}>
                <div className="card-body p-4">
                    <h5 className="card-title text-secondary mb-3 fw-bold">Pending Organization Approvals</h5>
                    <hr className="text-muted" />

                    {/* Conditional Rendering: Empty State vs Table */}
                    {unverifiedUsers.length === 0 ? (
                        <div className="alert alert-success text-center mt-4 border-0 shadow-sm">
                            <h5 className="m-0">🎉 All caught up! There are no pending approvals.</h5>
                        </div>
                    ) : (
                        <div className="table-responsive mt-4">
                            <table className="table table-hover align-middle text-center border">
                                <thead className="table-dark">
                                    <tr>
                                        <th>Organization Name</th>
                                        <th>Type</th>
                                        <th>Email</th>
                                        <th>Phone</th>
                                        <th>Address</th>
                                        <th>Action</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {unverifiedUsers.map((org) => (
                                        <tr key={org.id}>
                                            <td className="fw-bold">{org.name}</td>
                                            <td>
                                                <span className={`badge ${org.role === 'hospital' ? 'bg-danger' : 'bg-primary'} text-uppercase shadow-sm`}>
                                                    {org.role.replace('_', ' ')}
                                                </span>
                                            </td>
                                            <td>{org.email}</td>
                                            <td>{org.phone}</td>
                                            <td className="small text-muted">{org.address}</td>
                                            <td>
                                                <button
                                                    onClick={() => handleVerify(org.id, org.name)}
                                                    className="btn btn-sm btn-success fw-bold shadow-sm"
                                                >
                                                    ✅ Approve
                                                </button>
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

export default AdminDashboard;