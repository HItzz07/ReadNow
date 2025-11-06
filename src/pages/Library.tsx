import { useEffect, useState } from "react";
import { useAuth } from "@/lib/auth";
import { useNavigate } from "react-router-dom";
import { dbClient, isLocalDB } from "@/lib/db-config";
import { useTheme } from "@/lib/theme-provider";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { BookOpen, Upload, LogOut, FileText, Highlighter, Trash2, Sun, Moon, Eye, Search } from "lucide-react";
import { toast } from "sonner";
import ePub from "epubjs";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

interface Book {
  id: string;
  user_id: string;
  title: string;
  author?: string | null;
  cover_url?: string | null;
  file_path: string;
  progress?: number;
  last_opened?: string | null;
  created_at?: string;
}

const Library = () => {
  const { user, signOut } = useAuth();
  const { theme, setTheme } = useTheme();
  const navigate = useNavigate();
  const [books, setBooks] = useState<Book[]>([]);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [coverUrls, setCoverUrls] = useState<Record<string, string>>({});
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [bookToDelete, setBookToDelete] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState("");

  useEffect(() => {
    if (user) {
      fetchBooks();
    }
  }, [user]);

  // Load cover images from IndexedDB when books change
  useEffect(() => {
    if (isLocalDB && books.length > 0) {
      loadCoverUrls();
    }
  }, [books]);

  const loadCoverUrls = async () => {
    const urls: Record<string, string> = {};
    for (const book of books) {
      if (book.cover_url && book.cover_url.startsWith('indexeddb://')) {
        try {
          const filePath = book.cover_url.replace('indexeddb://', '');
          const storage = (dbClient.storage.from('books') as any);
          if (storage.getBlobUrl) {
            const blobUrl = await storage.getBlobUrl(filePath);
            if (blobUrl) {
              urls[book.id] = blobUrl;
            }
          }
        } catch (error) {
          console.error('Error loading cover for book:', book.id, error);
        }
      } else if (book.cover_url) {
        urls[book.id] = book.cover_url;
      }
    }
    setCoverUrls(urls);
  };

  const fetchBooks = async () => {
    try {
      if (!user) {
        setBooks([]);
        return;
      }
      
      const userId = user.id;
      console.log("Fetching books for user:", userId);
      
      const { data, error } = await dbClient
        .from("books")
        .select("*")
        .eq("user_id", userId)
        .order("last_opened", { ascending: false });

      if (error) {
        console.error("Fetch error:", error);
        throw error;
      }
      
      console.log("Fetched books:", data);
      setBooks(data || []);
    } catch (error) {
      console.error("Error fetching books:", error);
      toast.error("Failed to load books");
    } finally {
      setLoading(false);
    }
  };

  const handleDeleteBook = async (bookId: string) => {
    setBookToDelete(bookId);
    setDeleteDialogOpen(true);
  };

  const confirmDeleteBook = async () => {
    if (!bookToDelete) return;

    try {
      // Find the book to get file paths
      const book = books.find(b => b.id === bookToDelete);
      if (!book) {
        toast.error("Book not found");
        return;
      }

      // Delete from database
      const { error: deleteError } = await dbClient
        .from("books")
        .delete()
        .eq("id", bookToDelete);

      if (deleteError) {
        console.error("Error deleting book:", deleteError);
        toast.error("Failed to delete book");
        return;
      }

      // Delete files from IndexedDB if using local storage
      if (isLocalDB) {
        const storage = dbClient.storage.from('books') as any;
        
        // Delete EPUB file
        if (book.file_path) {
          try {
            await storage.remove([book.file_path]);
          } catch (err) {
            console.error("Error deleting EPUB file:", err);
          }
        }

        // Delete cover image
        if (book.cover_url && book.cover_url.startsWith('indexeddb://')) {
          const coverPath = book.cover_url.replace('indexeddb://', '');
          try {
            await storage.remove([coverPath]);
          } catch (err) {
            console.error("Error deleting cover file:", err);
          }
        }

        // Clean up blob URL
        if (coverUrls[bookToDelete]) {
          URL.revokeObjectURL(coverUrls[bookToDelete]);
          setCoverUrls(prev => {
            const newUrls = { ...prev };
            delete newUrls[bookToDelete];
            return newUrls;
          });
        }
      }

      // Update local state
      setBooks(prevBooks => prevBooks.filter(b => b.id !== bookToDelete));
      toast.success("Book deleted successfully");
      
    } catch (error) {
      console.error("Error deleting book:", error);
      toast.error("Failed to delete book");
    } finally {
      setDeleteDialogOpen(false);
      setBookToDelete(null);
    }
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    // Validate file type
    if (!file.name.toLowerCase().endsWith(".epub")) {
      toast.error("Please upload an EPUB file (.epub extension required)");
      return;
    }

    // Validate file size (max 50MB)
    const maxSize = 50 * 1024 * 1024; // 50MB
    if (file.size > maxSize) {
      toast.error("File size too large. Please upload a file smaller than 50MB");
      return;
    }

    // Check if user is authenticated
    if (!user) {
      toast.error("Please sign in to upload books");
      return;
    }

    // Double-check authentication with fresh session
    const { data: session, error: sessionError } = await dbClient.auth.getSession();
    if (sessionError || !session?.session?.user) {
      console.error("Session error:", sessionError);
      toast.error("Authentication session expired. Please sign in again.");
      return;
    }
    
    const currentUser = session.session.user;
    const userId = currentUser.id;
    
    console.log("Current user for upload:", {
      user: currentUser,
      userId: userId,
      isAuthenticated: !!currentUser,
      session: !!session?.session
    });
    
    setUploading(true);
    try {
      // Test database access first
      console.log("Testing database access...");
      try {
        const result = await dbClient
          .from("books")
          .select("id")
          .eq("user_id", userId)
          .order("created_at", { ascending: false });
        
        console.log("Database access test passed:", result);
      } catch (error) {
        console.error("Database test failed:", error);
        toast.error("Database access issue");
        return;
      }
      const arrayBuffer = await file.arrayBuffer();
      const book = ePub(arrayBuffer);
      await book.ready;

      const metadata = await book.loaded.metadata;
      
      // Check for duplicate books (same title and author)
      const bookTitle = metadata.title || "Unknown";
      const bookAuthor = metadata.creator || null;
      
      const existingBook = books.find(b => {
        const titleMatch = b.title.toLowerCase() === bookTitle.toLowerCase();
        const authorMatch = (!b.author && !bookAuthor) || 
                          (b.author && bookAuthor && b.author.toLowerCase() === bookAuthor.toLowerCase());
        return titleMatch && authorMatch;
      });

      if (existingBook) {
        toast.error(`This book "${bookTitle}" is already in your library`);
        setUploading(false);
        return;
      }
      
      // Create a safe filename
      const timestamp = Date.now();
      const safeFileName = file.name.replace(/[^a-zA-Z0-9.-]/g, '_');
      const folderPath = currentUser.id;
      const filePath = `${folderPath}/${timestamp}_${safeFileName}`;

      // Upload the EPUB file
      const { error: uploadError } = await dbClient.storage
        .from("books")
        .upload(filePath, file);

      if (uploadError) throw uploadError;

      // Handle cover image extraction and upload
      let coverUrl = null;
      try {
        const cover = await book.coverUrl();
        if (cover && cover.startsWith('blob:')) {
          // Convert blob to file and upload to storage
          const response = await fetch(cover);
          const coverBlob = await response.blob();
          const coverFile = new File([coverBlob], `${timestamp}_cover.jpg`, { type: 'image/jpeg' });
          const coverFileName = `${folderPath}/covers/${timestamp}_cover.jpg`;
          
          const { error: coverUploadError } = await dbClient.storage
            .from("books")
            .upload(coverFileName, coverFile);
          
          if (!coverUploadError) {
            // Store IndexedDB path reference
            coverUrl = `indexeddb://${coverFileName}`;
          }
        }
      } catch (coverError) {
        console.warn("Could not extract cover image:", coverError);
      }

      // Check current session before inserting
      const { data: session } = await dbClient.auth.getSession();
      console.log("Current session:", session);

      // Insert book record
      const bookRecord = {
        user_id: userId,
        title: metadata.title || "Untitled",
        author: metadata.creator || null,
        cover_url: coverUrl,
        file_path: filePath,
      };

      console.log("Inserting book record:", bookRecord);
      
      const { error: insertError, data: insertData } = await dbClient
        .from("books")
        .insert(bookRecord);

      if (insertError) {
        console.error("Insert error details:", {
          error: insertError,
          message: insertError.message,
          details: insertError.details,
          hint: insertError.hint,
          code: insertError.code
        });
        throw insertError;
      }

      console.log("Book inserted successfully:", insertData);

      toast.success("Book uploaded successfully!");
      fetchBooks();
    } catch (error: any) {
      console.error("Upload error:", error);
      if (error.message?.includes('quota')) {
        toast.error("Storage quota exceeded. Try uploading a smaller EPUB file or clear some space.");
      } else if (error.message?.includes('Row Level Security')) {
        toast.error("Authentication required to upload books. Please sign in.");
      } else if (error.message?.includes('duplicate')) {
        toast.error("This book has already been uploaded");
      } else {
        toast.error(`Failed to upload book: ${error.message || 'Unknown error'}`);
      }
    } finally {
      setUploading(false);
      e.target.value = "";
    }
  };

  const openBook = (bookId: string) => {
    navigate(`/reader/${bookId}`);
  };

  // Filter books based on search query
  const filteredBooks = books.filter((book) => {
    const query = searchQuery.toLowerCase();
    const titleMatch = book.title.toLowerCase().includes(query);
    const authorMatch = book.author?.toLowerCase().includes(query);
    return titleMatch || authorMatch;
  });

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary"></div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-background via-background to-primary/5">
      <header className="border-b bg-card/50 backdrop-blur-sm sticky top-0 z-10">
        <div className="container mx-auto px-4 py-4 flex items-center justify-between flex-wrap gap-4">
          <div className="flex items-center gap-2">
            <BookOpen className="h-6 w-6 text-primary" />
            <h1 className="text-2xl font-bold">My Library</h1>
          </div>
          <div className="flex items-center gap-2 flex-wrap">
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="outline" size="sm">
                  {theme === "light" && <Sun className="h-4 w-4" />}
                  {theme === "dark" && <Moon className="h-4 w-4" />}
                  {theme === "neutral" && <Eye className="h-4 w-4" />}
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuItem onClick={() => setTheme("light")}>
                  <Sun className="h-4 w-4 mr-2" />
                  Light
                </DropdownMenuItem>
                <DropdownMenuItem onClick={() => setTheme("dark")}>
                  <Moon className="h-4 w-4 mr-2" />
                  Dark
                </DropdownMenuItem>
                <DropdownMenuItem onClick={() => setTheme("neutral")}>
                  <Eye className="h-4 w-4 mr-2" />
                  Easy on Eyes
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
            <Button
              variant="outline"
              size="sm"
              onClick={() => navigate("/highlights")}
            >
              <Highlighter className="h-4 w-4 mr-2" />
              Highlights
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => navigate("/notes")}
            >
              <FileText className="h-4 w-4 mr-2" />
              Notes
            </Button>
            <Button variant="outline" size="sm" onClick={() => signOut()}>
              <LogOut className="h-4 w-4 mr-2" />
              Sign Out
            </Button>
          </div>
        </div>
      </header>

      <main className="container mx-auto px-4 py-8">
        <div className="mb-8 flex flex-col sm:flex-row gap-4 items-start sm:items-center justify-between">
          <div>
            {user ? (
              <>
                <label htmlFor="file-upload">
                  <Button disabled={uploading} className="cursor-pointer" asChild>
                    <span>
                      <Upload className="h-4 w-4 mr-2" />
                      {uploading ? "Processing EPUB..." : "Upload EPUB"}
                    </span>
                  </Button>
                </label>
                <input
                  id="file-upload"
                  type="file"
                  accept=".epub"
                  onChange={handleFileUpload}
                  className="hidden"
                  multiple={false}
                />
              </>
            ) : (
              <div className="text-center p-6 bg-card rounded-lg border">
                <h3 className="font-semibold mb-2">Sign In Required</h3>
                <p className="text-muted-foreground mb-4">
                  Please sign in to upload and read EPUB books
                </p>
                <Button onClick={() => navigate("/auth")}>
                  Sign In
                </Button>
              </div>
            )}
          </div>
          {books.length > 0 && (
            <div className="relative w-full sm:w-64">
              <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input
                type="text"
                placeholder="Search books..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="pl-10"
              />
            </div>
          )}
        </div>
        {uploading && (
          <div className="mb-4 text-sm text-muted-foreground">
            Please wait while we process your EPUB file...
          </div>
        )}

        {filteredBooks.length === 0 && books.length > 0 ? (
          <div className="text-center py-20">
            <Search className="h-16 w-16 text-muted-foreground mx-auto mb-4" />
            <h2 className="text-2xl font-semibold mb-2">No books found</h2>
            <p className="text-muted-foreground mb-6">
              Try searching with different keywords
            </p>
          </div>
        ) : books.length === 0 ? (
          <div className="text-center py-20">
            <BookOpen className="h-16 w-16 text-muted-foreground mx-auto mb-4" />
            <h2 className="text-2xl font-semibold mb-2">No books yet</h2>
            <p className="text-muted-foreground mb-6">
              Upload your first EPUB to start reading
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-6">
            {filteredBooks.map((book) => (
              <Card
                key={book.id}
                className="cursor-pointer hover:shadow-lg transition-all hover:scale-105 group relative"
              >
                <CardContent className="p-0">
                  <div 
                    className="aspect-[2/3] bg-gradient-to-br from-primary/10 to-primary/5 rounded-t-lg flex items-center justify-center overflow-hidden"
                    onClick={() => openBook(book.id)}
                  >
                    {coverUrls[book.id] ? (
                      <img
                        src={coverUrls[book.id]}
                        alt={book.title}
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <BookOpen className="h-16 w-16 text-primary/30" />
                    )}
                  </div>
                  <div className="p-4" onClick={() => openBook(book.id)}>
                    <h3 className="font-semibold text-sm line-clamp-2 mb-1">
                      {book.title}
                    </h3>
                    {book.author && (
                      <p className="text-xs text-muted-foreground line-clamp-1">
                        {book.author}
                      </p>
                    )}
                    {book.progress > 0 && (
                      <div className="mt-2">
                        <div className="h-1 bg-secondary rounded-full overflow-hidden">
                          <div
                            className="h-full bg-primary transition-all"
                            style={{ width: `${book.progress}%` }}
                          />
                        </div>
                        <p className="text-xs text-muted-foreground mt-1">
                          {Math.round(book.progress)}% complete
                        </p>
                      </div>
                    )}
                  </div>
                  <Button
                    variant="destructive"
                    size="icon"
                    className="absolute top-2 right-2 h-8 w-8 opacity-0 group-hover:opacity-100 transition-opacity"
                    onClick={(e) => {
                      e.stopPropagation();
                      handleDeleteBook(book.id);
                    }}
                  >
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </CardContent>
              </Card>
            ))}
          </div>
        )}
      </main>

      <AlertDialog open={deleteDialogOpen} onOpenChange={setDeleteDialogOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete Book</AlertDialogTitle>
            <AlertDialogDescription>
              Are you sure you want to delete this book? This action cannot be undone. The book file and all associated data will be permanently removed.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={confirmDeleteBook}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
};

export default Library;
