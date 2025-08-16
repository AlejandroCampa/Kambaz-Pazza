// src/App.jsx
import PazzaApp from "./pazza/PazzaApp";
import "react-quill/dist/quill.snow.css";

export default function App() {
  const courseId = "CS3200-SP25";
  // Let the role be switchable via localStorage (optional):
  const role = localStorage.getItem("pazza_user_role") || "instructor";

  return (
    <PazzaApp
    courseId="CS3200-SP25"
    userId="demo-instructor-1"
    userRole="instructor"
    baseUrl="http://localhost:8080"
  />
  
  );
}
