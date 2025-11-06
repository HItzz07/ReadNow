import { useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "@/lib/auth";
import { Button } from "@/components/ui/button";
import { BookOpen, Sparkles, Highlighter, FileText } from "lucide-react";

const Index = () => {
  const navigate = useNavigate();
  const { user, loading } = useAuth();

  // Removed auto-redirect to library

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary"></div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-background via-background to-primary/5">
      <div className="container mx-auto px-4 py-16">
        <div className="max-w-4xl mx-auto text-center space-y-8">
          <div className="space-y-4">
            <div className="flex justify-center mb-6">
              <div className="p-4 bg-primary/10 rounded-full">
                <BookOpen className="h-16 w-16 text-primary" />
              </div>
            </div>
            <h1 className="text-5xl md:text-6xl font-bold bg-clip-text text-transparent bg-gradient-to-r from-primary to-primary/60">
              Your Personal Reading Library
            </h1>
            <p className="text-xl text-muted-foreground max-w-2xl mx-auto">
              Upload, organize, and read your EPUB books with a beautiful, distraction-free reading experience
            </p>
          </div>

          <div className="grid md:grid-cols-3 gap-6 mt-12">
            <div className="p-6 rounded-lg bg-card border hover:shadow-lg transition-shadow">
              <div className="flex justify-center mb-4">
                <Sparkles className="h-10 w-10 text-primary" />
              </div>
              <h3 className="font-semibold text-lg mb-2">Beautiful Themes</h3>
              <p className="text-sm text-muted-foreground">
                Choose from light, dark, or realistic book themes for the perfect reading atmosphere
              </p>
            </div>

            <div className="p-6 rounded-lg bg-card border hover:shadow-lg transition-shadow">
              <div className="flex justify-center mb-4">
                <Highlighter className="h-10 w-10 text-primary" />
              </div>
              <h3 className="font-semibold text-lg mb-2">Smart Highlighting</h3>
              <p className="text-sm text-muted-foreground">
                Highlight text and organize your thoughts with color-coded highlights
              </p>
            </div>

            <div className="p-6 rounded-lg bg-card border hover:shadow-lg transition-shadow">
              <div className="flex justify-center mb-4">
                <FileText className="h-10 w-10 text-primary" />
              </div>
              <h3 className="font-semibold text-lg mb-2">Take Notes</h3>
              <p className="text-sm text-muted-foreground">
                Capture your insights and ideas while reading, all synced to the cloud
              </p>
            </div>
          </div>

          <div className="pt-8">
            <Button
              size="lg"
              className="text-lg px-8 py-6"
              onClick={() => navigate("/library")}
            >
              Get Started
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
};

export default Index;
