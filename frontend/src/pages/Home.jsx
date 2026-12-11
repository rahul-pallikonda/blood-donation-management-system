import { useState } from 'react';
import { Link, Navigate } from 'react-router-dom';

// --- THE 9 ELIGIBILITY QUESTIONS ---
const questions = [
    { text: "Are you currently taking any medication (e.g., antibiotics, blood thinners)?", subtext: "Certain medications, such as antibiotics or blood thinners, can affect the quality and safety of donated blood.", correctAnswer: "No" },
    { text: "Are you between 18 to 65 years of age?", subtext: "For your safety, there are minimum and maximum ages for blood donation. The minimum age is 18 and the maximum age is 65 for first-time donors.", correctAnswer: "Yes" },
    { text: "Is your body weight at least 45 kg?", subtext: "For safe blood donation, your body must have enough blood volume to recover quickly after donating. A minimum weight of 45 kg ensures that you can donate without putting yourself at risk of weakness or complications.", correctAnswer: "Yes" },
    { text: "Have you had any infection, fever, cold, cough, weakness, dizziness, or fatigue today?", subtext: "If you’re feeling unwell, your body needs its resources to recover, and donating blood may worsen your condition.", correctAnswer: "No" },
    { text: "Have you undergone any surgery or major dental procedure recently (last 6–12 months)?", subtext: "Recent surgeries or major dental work may involve infections, healing wounds, or medication use that make donation unsafe.", correctAnswer: "No" },
    { text: "Did you have at least 6 hours of sleep last night?", subtext: "Adequate rest before donation ensures your body is in a stable condition, helping you avoid dizziness or fatigue afterward.", correctAnswer: "Yes" },
    { text: "Did you eat a light (non-oily) meal 2–3 hours before donating?", subtext: "Eating a light, non-oily meal before donating helps maintain stable blood sugar and reduces the risk of dizziness during or after donation.", correctAnswer: "Yes" },
    { text: "Have you had any tattoos, piercings, or acupuncture in the last 6 months?", subtext: "These procedures may carry a risk of infections like hepatitis or HIV if done with unsterile equipment.", correctAnswer: "No" },
    { text: "Have you consumed alcohol in the last 24 hours?", subtext: "Alcohol affects hydration levels, blood composition, and judgment, making blood donation unsafe. It can also impair the quality of the donated blood.", correctAnswer: "No" }
];

const Home = () => {
    // --- 1. INITIAL SETUP & STATE ---
    const userString = localStorage.getItem('user');
    const user = userString ? JSON.parse(userString) : null;

    // Quiz State Variables
    const [showQuiz, setShowQuiz] = useState(false);
    const [currentQIndex, setCurrentQIndex] = useState(0);
    const [score, setScore] = useState(0);
    const [quizFinished, setQuizFinished] = useState(false);

    // Deep maroon color to match your e-RaktKosh screenshots
    const maroonColor = '#8A0315';

    // --- 2. SECURITY CHECK ---
    // If they are logged in and accidentally hit the Home page, instantly push them to their dashboard
    if (user) {
        if (user.role === 'admin') return <Navigate to="/admin-dashboard" />;
        if (user.role === 'hospital') return <Navigate to="/hospital-dashboard" />;
        if (user.role === 'blood_bank') return <Navigate to="/blood-bank-dashboard" />;
        if (user.role === 'donor') return <Navigate to="/donor-dashboard" />;
    }

    // --- 3. QUIZ LOGIC FUNCTIONS ---
    const handleAnswer = (userAnswer) => {
        // Check if they got it right
        if (userAnswer === questions[currentQIndex].correctAnswer) {
            setScore(score + 1);
        }

        // Move to next question or finish quiz
        if (currentQIndex < questions.length - 1) {
            setCurrentQIndex(currentQIndex + 1);
        } else {
            setQuizFinished(true);
        }
    };

    const restartQuiz = () => {
        setCurrentQIndex(0);
        setScore(0);
        setQuizFinished(false);
        setShowQuiz(false);
    };

    // --- 4. UI RENDERING ---
    return (
        <div className="container mt-4 mb-5 text-center">

            {/* HEADER SECTION */}
            <h1 className="display-4 fw-bold text-danger">Blood Donation Management System</h1>
            <p className="lead mt-2">Connecting Hospitals, Blood Banks, and Donors instantly.</p>

            {/* THE 3 CLICKABLE ROLE CARDS (Rebalanced to col-md-4) */}
            <div className="row g-4 justify-content-center mt-4">

                <div className="col-md-4 col-sm-6">
                    <Link to="/register" className="text-decoration-none">
                        <div className="card h-100 shadow-sm p-4 border-0" style={{ backgroundColor: '#282F44', color: 'white', borderRadius: '15px', transition: 'transform 0.2s' }} onMouseOver={e => e.currentTarget.style.transform = 'scale(1.03)'} onMouseOut={e => e.currentTarget.style.transform = 'scale(1)'}>
                            <h1 className="display-4 mb-3">👤</h1>
                            <h4 className="fw-bold">Donor</h4>
                            <p className="text-light small m-0">Register to save lives</p>
                        </div>
                    </Link>
                </div>

                <div className="col-md-4 col-sm-6">
                    <Link to="/register" className="text-decoration-none">
                        <div className="card h-100 shadow-sm p-4 border-0" style={{ backgroundColor: '#282F44', color: 'white', borderRadius: '15px', transition: 'transform 0.2s' }} onMouseOver={e => e.currentTarget.style.transform = 'scale(1.03)'} onMouseOut={e => e.currentTarget.style.transform = 'scale(1)'}>
                            <h1 className="display-4 mb-3">🏥</h1>
                            <h4 className="fw-bold">Hospital</h4>
                            <p className="text-light small m-0">Request blood units</p>
                        </div>
                    </Link>
                </div>

                <div className="col-md-4 col-sm-6">
                    <Link to="/register" className="text-decoration-none">
                        <div className="card h-100 shadow-sm p-4 border-0" style={{ backgroundColor: '#282F44', color: 'white', borderRadius: '15px', transition: 'transform 0.2s' }} onMouseOver={e => e.currentTarget.style.transform = 'scale(1.03)'} onMouseOut={e => e.currentTarget.style.transform = 'scale(1)'}>
                            <h1 className="display-4 mb-3">🏦</h1>
                            <h4 className="fw-bold">Blood Bank</h4>
                            <p className="text-light small m-0">Manage your inventory</p>
                        </div>
                    </Link>
                </div>

            </div>

            {/* --- DYNAMIC ELIGIBILITY SECTION --- */}
            <div className="row align-items-center mt-5 p-5 bg-white rounded shadow-sm border border-2">

                <div className="col-md-8 text-start">

                    {/* VIEW 1: Standard Landing View */}
                    {!showQuiz && !quizFinished && (
                        <div className="animate__animated animate__fadeIn">
                            <h1 className="fw-bold mb-4" style={{ color: maroonColor }}>Who Can Donate</h1>
                            <p className="fs-5 text-dark">
                                Donating blood is a simple, safe and life-saving act. But not everyone may be eligible to donate. To ensure the safety of both donors and recipients, certain health criteria must be met.
                            </p>
                            <p className="fs-5 text-dark mb-4">
                                Down below is a Questionnaire provided to assess the Health percentage based on general norms.
                            </p>
                            <div className="d-flex gap-3 flex-wrap">
                                <button onClick={() => setShowQuiz(true)} className="btn btn-lg fw-bold px-4 py-2 text-white shadow-sm" style={{ backgroundColor: maroonColor }}>
                                    Check your eligibility
                                </button>
                                <Link to="/register" className="btn btn-lg fw-bold px-4 py-2 shadow-sm" style={{ border: `2px solid ${maroonColor}`, color: maroonColor, backgroundColor: 'white' }}>
                                    Find Nearby Camps
                                </Link>
                            </div>
                        </div>
                    )}

                    {/* VIEW 2: The Active Quiz */}
                    {showQuiz && !quizFinished && (
                        <div className="animate__animated animate__fadeIn">
                            <div className="d-flex justify-content-between align-items-center mb-1">
                                <h2 className="fw-bold m-0" style={{ color: maroonColor }}>Check Your Eligibility</h2>
                                <button onClick={restartQuiz} className="btn-close" aria-label="Close"></button>
                            </div>
                            <p className="text-muted mb-4 fw-bold">Question {currentQIndex + 1} of {questions.length}</p>

                            <h3 className="mb-3" style={{ color: maroonColor, lineHeight: '1.4' }}>
                                {questions[currentQIndex].text}
                            </h3>

                            <p className="text-dark fs-5 mb-4">
                                {questions[currentQIndex].subtext}
                            </p>

                            <div className="d-flex gap-3">
                                <button onClick={() => handleAnswer('Yes')} className="btn btn-lg fw-bold px-5 py-2 text-white shadow-sm" style={{ backgroundColor: maroonColor }}>
                                    Yes
                                </button>
                                <button onClick={() => handleAnswer('No')} className="btn btn-lg fw-bold px-5 py-2 bg-white shadow-sm" style={{ border: `2px solid ${maroonColor}`, color: maroonColor }}>
                                    No
                                </button>
                            </div>
                        </div>
                    )}

                    {/* VIEW 3: The Result Screen */}
                    {quizFinished && (
                        <div className="animate__animated animate__fadeIn">
                            <h2 className="fw-bold mb-3" style={{ color: maroonColor }}>Your donation analysis has been done.</h2>
                            <p className="fs-4 text-dark mb-2">
                                According to our analysis your eligibility of donating blood is <strong className="fs-3 text-success">{(score / questions.length * 100).toFixed(1)}%.</strong>
                            </p>
                            <p className="fs-5 text-muted mb-4">
                                * A doctor will re-verify donor eligibility before actual blood donation.
                            </p>

                            <div className="d-flex gap-3 flex-wrap">
                                <button onClick={restartQuiz} className="btn btn-lg fw-bold px-4 py-2 text-white shadow-sm" style={{ backgroundColor: maroonColor }}>
                                    Start Over
                                </button>

                                {/* If score is high enough, prompt them to register! */}
                                {(score / questions.length * 100) > 70 && (
                                    <Link to="/register" className="btn btn-lg fw-bold px-4 py-2 shadow-sm" style={{ border: `2px solid ${maroonColor}`, color: maroonColor, backgroundColor: 'white' }}>
                                        Register as Donor Now
                                    </Link>
                                )}
                            </div>
                        </div>
                    )}

                </div>

                {/* Decorative Graphic column */}
                <div className="col-md-4 text-center d-none d-md-flex align-items-center justify-content-center">
                    <h1 style={{ fontSize: '10rem', color: maroonColor, opacity: '0.9' }}>🩸</h1>
                </div>

            </div>

        </div>
    );
};

export default Home;