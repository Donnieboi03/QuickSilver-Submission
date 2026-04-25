// Legacy fallback — real entry is CommandCenter mounted at "/" in App.tsx.
import { Navigate } from "react-router-dom";

const Index = () => <Navigate to="/" replace />;

export default Index;
