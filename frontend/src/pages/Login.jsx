import { useState } from 'react';
import axios from 'axios';
import { useNavigate } from 'react-router-dom';

const Login = () => {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [message, setMessage] = useState('');
  const navigate = useNavigate();

  const handleSubmit = async (e) => {
    e.preventDefault();
    setMessage('Logging in...');
    try {
      const response = await axios.post('http://localhost:5000/api/login', { email, password });

      // Save the token and user details to keep them logged in
      localStorage.setItem('token', response.data.token);
      localStorage.setItem('user', JSON.stringify(response.data.user));

      setMessage('Login successful! Redirecting...');

      // --- UPGRADED: Role-Based Redirection ---
      setTimeout(() => {
        const userRole = response.data.user.role;

        // Route them to their specific dashboard based on their role
        if (userRole === 'admin') {
          navigate('/admin-dashboard');
        } else if (userRole === 'hospital') {
          navigate('/hospital-dashboard');
        } else if (userRole === 'blood_bank') {
          navigate('/blood-bank-dashboard'); // Make sure this matches your App.jsx route name!
        } else if (userRole === 'donor') {
          navigate('/donor-dashboard');
        } else {
          navigate('/'); // Fallback just in case
        }

        window.location.reload();
      }, 1000);
      // ----------------------------------------

    } catch (error) {
      // This will now perfectly catch the "Pending Admin Verification" error we set up!
      setMessage(error.response?.data?.error || "Login failed");
    }
  };

  return (
    <div className="container mt-5 mb-5">
      <div className="row justify-content-center">
        <div className="col-md-5">
          <div className="card shadow p-4 border-top border-danger border-4">
            <h2 className="text-center mb-4">Login to BDMS</h2>

            {message && (
              <div className={`alert ${message.includes('successful') ? 'alert-success' : 'alert-danger'}`}>
                {message}
              </div>
            )}

            <form onSubmit={handleSubmit}>
              <div className="mb-3">
                <input type="email" className="form-control" placeholder="Email Address"
                  value={email} onChange={(e) => setEmail(e.target.value)} required />
              </div>
              <div className="mb-3">
                <input type="password" className="form-control" placeholder="Password"
                  value={password} onChange={(e) => setPassword(e.target.value)} required />
              </div>
              <button type="submit" className="btn btn-danger w-100 fw-bold">Login</button>
            </form>

          </div>
        </div>
      </div>
    </div>
  );
};

export default Login;