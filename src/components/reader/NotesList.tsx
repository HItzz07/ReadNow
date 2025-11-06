import { useEffect, useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Trash2 } from "lucide-react";
import { toast } from "sonner";

interface Note {
  id: string;
  text: string;
  note: string;
  cfiRange: string;
  createdAt: string;
}

export const NotesList = ({ bookId }: { bookId: string }) => {
  const [notes, setNotes] = useState<Note[]>([]);

  useEffect(() => {
    fetchNotes();
  }, [bookId]);

  const fetchNotes = () => {
    try {
      const stored = localStorage.getItem(`notes_${bookId}`);
      const data = stored ? JSON.parse(stored) : [];
      setNotes(data);
      console.log("Loaded notes:", data);
    } catch (error) {
      console.error("Error fetching notes:", error);
      setNotes([]);
    }
  };

  const deleteNote = (id: string) => {
    try {
      const stored = localStorage.getItem(`notes_${bookId}`);
      const data = stored ? JSON.parse(stored) : [];
      const filtered = data.filter((n: Note) => n.id !== id);
      localStorage.setItem(`notes_${bookId}`, JSON.stringify(filtered));
      
      toast.success("Note deleted");
      fetchNotes();
    } catch (error) {
      console.error("Error deleting note:", error);
      toast.error("Failed to delete note");
    }
  };

  return (
    <Card className="w-80 absolute right-4 top-20 z-20 shadow-xl max-h-[600px] overflow-hidden flex flex-col">
      <CardHeader>
        <CardTitle className="text-lg">Notes</CardTitle>
      </CardHeader>
      <CardContent className="overflow-y-auto flex-1">
        {notes.length === 0 ? (
          <p className="text-sm text-muted-foreground text-center py-8">
            No notes yet
          </p>
        ) : (
          <div className="space-y-4">
            {notes.map((note) => (
              <div
                key={note.id}
                className="p-3 rounded-lg border bg-card group hover:shadow-md transition-shadow"
              >
                {note.text && (
                  <p className="text-xs font-medium text-muted-foreground mb-2 italic">
                    "{note.text}"
                  </p>
                )}
                <p className="text-sm mb-2 whitespace-pre-wrap">{note.note}</p>
                <div className="flex items-center justify-between">
                  <span className="text-xs text-muted-foreground">
                    {new Date(note.createdAt).toLocaleDateString()}
                  </span>
                  <Button
                    variant="ghost"
                    size="sm"
                    className="opacity-0 group-hover:opacity-100 transition-opacity"
                    onClick={() => deleteNote(note.id)}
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
