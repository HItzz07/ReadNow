import { useEffect, useState } from "react";
import { useAuth } from "@/lib/auth";
import { useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { ArrowLeft, Trash2 } from "lucide-react";
import { toast } from "sonner";

interface Highlight {
  id: string;
  text: string;
  color: string;
  chapter_title: string | null;
  created_at: string;
  books: {
    title: string;
  };
}

const Highlights = () => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [highlights, setHighlights] = useState<Highlight[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!user) {
      navigate("/auth");
      return;
    }
    fetchHighlights();
  }, [user, navigate]);

  const fetchHighlights = async () => {
    try {
      const { data, error } = await supabase
        .from("highlights")
        .select("*, books(title)")
        .order("created_at", { ascending: false });

      if (error) throw error;
      setHighlights(data || []);
    } catch (error) {
      console.error("Error fetching highlights:", error);
      toast.error("Failed to load highlights");
    } finally {
      setLoading(false);
    }
  };

  const deleteHighlight = async (id: string) => {
    try {
      const { error } = await supabase
        .from("highlights")
        .delete()
        .eq("id", id);

      if (error) throw error;
      toast.success("Highlight deleted");
      fetchHighlights();
    } catch (error) {
      console.error("Error deleting highlight:", error);
      toast.error("Failed to delete highlight");
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary"></div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-background via-background to-primary/5">
      <header className="border-b bg-card/50 backdrop-blur-sm">
        <div className="container mx-auto px-4 py-4">
          <Button
            variant="ghost"
            size="sm"
            onClick={() => navigate("/library")}
            className="mb-2"
          >
            <ArrowLeft className="h-4 w-4 mr-2" />
            Back to Library
          </Button>
          <h1 className="text-2xl font-bold">All Highlights</h1>
        </div>
      </header>

      <main className="container mx-auto px-4 py-8 max-w-4xl">
        {highlights.length === 0 ? (
          <div className="text-center py-20">
            <p className="text-muted-foreground">No highlights yet</p>
          </div>
        ) : (
          <div className="space-y-4">
            {highlights.map((highlight) => (
              <Card key={highlight.id} className="group">
                <CardContent className="p-6">
                  <div className="flex justify-between items-start gap-4">
                    <div className="flex-1">
                      <h3 className="font-semibold mb-1">{highlight.books.title}</h3>
                      {highlight.chapter_title && (
                        <p className="text-sm text-muted-foreground mb-2">
                          {highlight.chapter_title}
                        </p>
                      )}
                      <p
                        className="p-3 rounded-md mb-2"
                        style={{ backgroundColor: `${highlight.color}20` }}
                      >
                        {highlight.text}
                      </p>
                      <span className="text-xs text-muted-foreground">
                        {new Date(highlight.created_at).toLocaleDateString()}
                      </span>
                    </div>
                    <Button
                      variant="ghost"
                      size="sm"
                      className="opacity-0 group-hover:opacity-100 transition-opacity"
                      onClick={() => deleteHighlight(highlight.id)}
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        )}
      </main>
    </div>
  );
};

export default Highlights;
