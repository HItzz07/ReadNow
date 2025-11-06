import { useEffect, useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Trash2 } from "lucide-react";
import { toast } from "sonner";

interface Highlight {
  id: string;
  text: string;
  color: string;
  cfiRange: string;
  createdAt: string;
}

export const HighlightsList = ({ bookId }: { bookId: string }) => {
  const [highlights, setHighlights] = useState<Highlight[]>([]);

  useEffect(() => {
    fetchHighlights();
  }, [bookId]);

  const fetchHighlights = () => {
    try {
      const stored = localStorage.getItem(`highlights_${bookId}`);
      const data = stored ? JSON.parse(stored) : [];
      setHighlights(data);
      console.log("Loaded highlights:", data);
    } catch (error) {
      console.error("Error fetching highlights:", error);
      setHighlights([]);
    }
  };

  const deleteHighlight = (id: string) => {
    try {
      const stored = localStorage.getItem(`highlights_${bookId}`);
      const data = stored ? JSON.parse(stored) : [];
      const filtered = data.filter((h: Highlight) => h.id !== id);
      localStorage.setItem(`highlights_${bookId}`, JSON.stringify(filtered));
      
      toast.success("Highlight deleted");
      fetchHighlights();
    } catch (error) {
      console.error("Error deleting highlight:", error);
      toast.error("Failed to delete highlight");
    }
  };

  return (
    <Card className="w-80 absolute right-4 top-20 z-20 shadow-xl max-h-[600px] overflow-hidden flex flex-col">
      <CardHeader>
        <CardTitle className="text-lg">Highlights</CardTitle>
      </CardHeader>
      <CardContent className="overflow-y-auto flex-1">
        {highlights.length === 0 ? (
          <p className="text-sm text-muted-foreground text-center py-8">
            No highlights yet
          </p>
        ) : (
          <div className="space-y-4">
            {highlights.map((highlight) => (
              <div
                key={highlight.id}
                className="p-3 rounded-lg border group hover:shadow-md transition-shadow"
                style={{ backgroundColor: `${highlight.color}20` }}
              >
                <p className="text-sm mb-2">{highlight.text}</p>
                <div className="flex items-center justify-between">
                  <span className="text-xs text-muted-foreground">
                    {new Date(highlight.createdAt).toLocaleDateString()}
                  </span>
                  <Button
                    variant="ghost"
                    size="sm"
                    className="opacity-0 group-hover:opacity-100 transition-opacity"
                    onClick={() => deleteHighlight(highlight.id)}
                  >
                    <Trash2 className="h-3 w-3" />
                  </Button>
                </div>
              </div>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
};
