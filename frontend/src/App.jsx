import { BrowserRouter as Router, Routes, Route, Link } from 'react-router-dom';
import Home from './pages/Home';
import Login from './pages/Login';
import Register from './pages/Register';


import AdminDashboard from './pages/AdminDashboard';
import DonorDashboard from './pages/DonorDashboard';
import HospitalDashboard from './pages/HospitalDashboard';
import BloodBankDashboard from './pages/BloodBankDashboard';

function App() {
  // 1. Check if the user is logged in by looking for the token
  const token = localStorage.getItem('token');

  // 2. Grab the user details (like their name) from local storage
  const userString = localStorage.getItem('user');
  const user = userString ? JSON.parse(userString) : null;

  // 3. The function that runs when they click "Logout"
  const handleLogout = () => {
    localStorage.removeItem('token'); // Delete the ID badge
    localStorage.removeItem('user');  // Delete the user data
    window.location.href = '/login';  // Send them back to the login page
  };

  return (
    <Router>
      <nav className="navbar navbar-expand-lg navbar-dark bg-danger shadow-sm">
        <div className="container">
          <Link className="navbar-brand fw-bold" to="/">BDMS</Link>

          {/* ms-auto pushes these links to the right side of the screen */}
          <div className="navbar-nav ms-auto align-items-center">
            <Link className="nav-link" to="/">Home</Link>

            {/* 4. CONDITIONAL RENDERING */}
            {token ? (
              /* --- What to show if they ARE logged in --- */
              <>
                <span className="nav-link text-warning fw-bold mx-3">
                  Welcome, {user?.name}
                </span>
                <button onClick={handleLogout} className="btn btn-outline-light btn-sm">
                  Logout
                </button>
              </>
            ) : (
              /* --- What to show if they are NOT logged in --- */
              <>
                <Link className="nav-link" to="/login">Login</Link>
                <Link className="nav-link" to="/register">Register</Link>
              </>
            )}
          </div>
        </div>
      </nav>

      {/* The pages that change based on the URL */}
      <div className="container mt-4">
        <Routes>
          {/* Public Pages */}
          <Route path="/" element={<Home />} />
          <Route path="/login" element={<Login />} />
          <Route path="/register" element={<Register />} />

          {/* Secure Dashboards */}
          <Route path="/admin-dashboard" element={<AdminDashboard />} />
          <Route path="/donor-dashboard" element={<DonorDashboard />} />
          <Route path="/hospital-dashboard" element={<HospitalDashboard />} />
          <Route path="/blood-bank-dashboard" element={<BloodBankDashboard />} />
        </Routes>
      </div>
    </Router>
  );
}

export default App;