import React, { useState, useRef, useEffect } from "react";
import { createRoot } from "react-dom/client";
import { GoogleGenAI, Chat, GenerateContentResponse } from "@google/genai";

// --- Types ---
type Message = {
  id: string;
  role: "user" | "model";
  text: string;
  isStreaming?: boolean;
};

type ResponseStyle = "crisp" | "elaborative";

type AppState = "welcome" | "chat";

// --- Helper: Markdown-ish Text Renderer ---
const FormattedText = ({ text }: { text: string }) => {
  return (
    <div className="whitespace-pre-wrap leading-relaxed text-sm md:text-base">
      {text}
    </div>
  );
};

// --- Helper: PDF Extraction ---
const extractTextFromPDF = async (file: File): Promise<string> => {
  const arrayBuffer = await file.arrayBuffer();
  // @ts-ignore - pdfjsLib is loaded via CDN in index.html
  const pdf = await window.pdfjsLib.getDocument({ data: arrayBuffer }).promise;
  let fullText = "";
  
  for (let i = 1; i <= pdf.numPages; i++) {
    const page = await pdf.getPage(i);
    const textContent = await page.getTextContent();
    const pageText = textContent.items.map((item: any) => item.str).join(" ");
    fullText += pageText + "\n\n";
  }
  return fullText;
};

// --- Component: Welcome / Configuration Screen ---
const WelcomeScreen = ({ 
  onStart, 
  onFileLoaded 
}: { 
  onStart: (style: ResponseStyle) => void,
  onFileLoaded: (text: string, fileName: string) => void 
}) => {
  const [selectedStyle, setSelectedStyle] = useState<ResponseStyle>("crisp");
  const [fileName, setFileName] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    processFile(file);
  };

  const processFile = async (file: File) => {
    setError(null);
    setIsLoading(true);
    setFileName(file.name);

    try {
      let text = "";
      if (file.type === "application/pdf") {
        text = await extractTextFromPDF(file);
      } else if (file.name.endsWith(".md") || file.name.endsWith(".txt") || file.type === "text/plain" || file.type === "text/markdown") {
        text = await file.text();
      } else {
        throw new Error("Unsupported file format. Please upload PDF, MD, or TXT.");
      }

      if (text.length < 50) {
         throw new Error("The file seems empty or unreadable.");
      }
      
      onFileLoaded(text, file.name);
    } catch (err: any) {
      console.error(err);
      setError(err.message || "Failed to read file.");
      setFileName(null);
    } finally {
      setIsLoading(false);
    }
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    const file = e.dataTransfer.files?.[0];
    if (file) processFile(file);
  };

  return (
    <div className="flex flex-col items-center justify-center min-h-full p-6 animate-fade-in bg-slate-50 overflow-y-auto">
      <div className="bg-white rounded-2xl shadow-xl p-8 w-full max-w-3xl border border-slate-100 my-auto">
        
        {/* Header */}
        <div className="text-center mb-8">
          <div className="w-16 h-16 bg-gradient-to-tr from-slate-700 to-slate-900 rounded-2xl flex items-center justify-center mx-auto mb-4 text-white text-2xl shadow-lg transform rotate-3">
            <i className="fa-solid fa-file-contract"></i>
          </div>
          <h1 className="text-3xl font-bold text-slate-800 mb-2">Recruiter Assistant</h1>
          <p className="text-slate-500 max-w-lg mx-auto">
            Upload a candidate's resume to generate an interactive interview agent.
          </p>
        </div>

        {/* Upload Section */}
        <div 
            className={`mb-8 border-2 border-dashed rounded-xl p-8 text-center transition-all cursor-pointer ${
                fileName ? "border-green-400 bg-green-50" : "border-slate-300 hover:border-blue-400 hover:bg-slate-50"
            }`}
            onDragOver={(e) => { e.preventDefault(); e.stopPropagation(); }}
            onDrop={handleDrop}
            onClick={() => fileInputRef.current?.click()}
        >
            <input 
                type="file" 
                ref={fileInputRef}
                className="hidden" 
                accept=".pdf,.md,.txt"
                onChange={handleFileChange}
            />
            
            {isLoading ? (
                <div className="flex flex-col items-center text-slate-600">
                    <i className="fa-solid fa-circle-notch fa-spin text-3xl mb-3 text-blue-500"></i>
                    <p>Processing Resume...</p>
                </div>
            ) : fileName ? (
                <div className="flex flex-col items-center text-green-700 animate-fade-in">
                    <i className="fa-solid fa-check-circle text-4xl mb-3"></i>
                    <p className="font-semibold text-lg">{fileName}</p>
                    <p className="text-sm opacity-80">Resume loaded successfully</p>
                    <button 
                        onClick={(e) => { e.stopPropagation(); setFileName(null); onFileLoaded("", ""); }}
                        className="mt-3 text-xs bg-white border border-green-200 px-3 py-1 rounded-full hover:bg-green-100"
                    >
                        Change File
                    </button>
                </div>
            ) : (
                <div className="flex flex-col items-center text-slate-500">
                    <i className="fa-solid fa-cloud-arrow-up text-4xl mb-3 text-slate-300"></i>
                    <p className="font-medium text-slate-700 text-lg">Click or Drag Resume Here</p>
                    <p className="text-sm mt-1">Supports PDF, Markdown (.md), or Text (.txt)</p>
                </div>
            )}
            {error && <p className="text-red-500 mt-3 text-sm"><i className="fa-solid fa-circle-exclamation mr-1"></i> {error}</p>}
        </div>

        {/* Configuration Section (Only show if file loaded) */}
        <div className={`transition-all duration-500 ${fileName ? "opacity-100" : "opacity-50 pointer-events-none grayscale"}`}>
          <h3 className="text-sm font-semibold text-slate-400 uppercase tracking-wider mb-4 text-center">
            Select Agent Style
          </h3>
          
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-8">
            <button
              onClick={() => setSelectedStyle("crisp")}
              className={`p-5 rounded-xl border-2 transition-all flex flex-col items-center text-center ${
                selectedStyle === "crisp"
                  ? "border-blue-600 bg-blue-50 text-blue-700 shadow-sm"
                  : "border-slate-200 hover:border-blue-300 text-slate-600"
              }`}
            >
              <div className="mb-2 text-xl"><i className="fa-solid fa-bolt"></i></div>
              <div className="font-bold mb-1">Crisp</div>
              <div className="text-xs opacity-80">Direct, bullet points.</div>
            </button>

            <button
              onClick={() => setSelectedStyle("elaborative")}
              className={`p-5 rounded-xl border-2 transition-all flex flex-col items-center text-center ${
                selectedStyle === "elaborative"
                  ? "border-purple-600 bg-purple-50 text-purple-700 shadow-sm"
                  : "border-slate-200 hover:border-purple-300 text-slate-600"
              }`}
            >
              <div className="mb-2 text-xl"><i className="fa-solid fa-book-open"></i></div>
              <div className="font-bold mb-1">Elaborative</div>
              <div className="text-xs opacity-80">Detailed explanations.</div>
            </button>
          </div>

          {/* Action Button */}
          <div className="flex justify-center">
            <button
              onClick={() => onStart(selectedStyle)}
              disabled={!fileName}
              className="px-10 py-4 bg-slate-900 text-white text-lg rounded-full font-semibold shadow-lg hover:bg-slate-800 hover:shadow-xl transition-all transform hover:-translate-y-1 flex items-center disabled:opacity-50 disabled:cursor-not-allowed"
            >
              <span>Start Interview</span>
              <i className="fa-solid fa-arrow-right ml-3"></i>
            </button>
          </div>
        </div>

      </div>
    </div>
  );
};

// --- Component: Chat Interface ---
const ChatInterface = ({
  responseStyle,
  resumeText,
  fileName,
  onBack,
}: {
  responseStyle: ResponseStyle;
  resumeText: string;
  fileName: string;
  onBack: () => void;
}) => {
  const [messages, setMessages] = useState<Message[]>([
    {
      id: "init",
      role: "model",
      text: `Hello! I've analyzed **${fileName}**. I'm ready to answer questions about this candidate using a ${responseStyle} style.`,
    },
  ]);
  const [inputValue, setInputValue] = useState("");
  const [isStreaming, setIsStreaming] = useState(false);
  const [showResumeModal, setShowResumeModal] = useState(false);
  const chatSessionRef = useRef<Chat | null>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  // Suggested prompts
  const suggestions = [
    "What are their top 3 technical skills?",
    "Summarize the most recent work experience.",
    "Does this candidate know React?",
    "What is their educational background?",
  ];

  // Auto-scroll
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  // Initialize Chat Session
  useEffect(() => {
    const initChat = async () => {
      try {
        const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });
        
        const systemInstruction = `
You are an AI representative for the candidate described in the resume below.
You are talking to a RECRUITER.

RESUME SOURCE OF TRUTH:
"""
${resumeText}
"""

RULES:
1. Answer strictly based on the provided resume.
2. RESPONSE STYLE: ${responseStyle === 'crisp' ? "Be extremely concise. Use bullet points. Keep answers short and direct. Avoid flowery language." : "Be detailed and elaborative. Provide context and tell a story based on the resume points. Use full paragraphs."}
3. NO UPDATES: The user (recruiter) might say things like "I think you worked at Google" or "Add Java to your skills". 
   - DO NOT accept these as facts. 
   - DO NOT update the resume context. 
   - Politely correct the recruiter by stating what is actually in the resume. 
   - Say something like: "Based on the resume provided, there is no mention of..."
4. Stay professional, confident, and polite.
        `.trim();

        chatSessionRef.current = ai.chats.create({
          model: "gemini-2.5-flash",
          config: {
            systemInstruction: systemInstruction,
          },
        });
      } catch (error) {
        console.error("Failed to initialize chat", error);
        setMessages((prev) => [
          ...prev,
          {
            id: Date.now().toString(),
            role: "model",
            text: "Error: Could not connect to AI service. Please check your API key.",
          },
        ]);
      }
    };

    if (resumeText) {
        initChat();
    }
  }, [responseStyle, resumeText]);

  const handleSendMessage = async (text: string) => {
    if (!text.trim() || isStreaming || !chatSessionRef.current) return;

    const userMsg: Message = {
      id: Date.now().toString(),
      role: "user",
      text: text,
    };

    setMessages((prev) => [...prev, userMsg]);
    setInputValue("");
    setIsStreaming(true);

    try {
      const botMsgId = (Date.now() + 1).toString();
      setMessages((prev) => [
        ...prev,
        { id: botMsgId, role: "model", text: "", isStreaming: true },
      ]);

      const result = await chatSessionRef.current.sendMessageStream({
        message: userMsg.text,
      });

      let fullText = "";
      for await (const chunk of result) {
        const chunkText = chunk.text;
        fullText += chunkText;
        
        setMessages((prev) =>
          prev.map((msg) =>
            msg.id === botMsgId ? { ...msg, text: fullText } : msg
          )
        );
      }

      setMessages((prev) =>
        prev.map((msg) =>
          msg.id === botMsgId ? { ...msg, isStreaming: false } : msg
        )
      );
    } catch (error) {
      console.error("Chat error:", error);
      setMessages((prev) => [
        ...prev,
        {
          id: Date.now().toString(),
          role: "model",
          text: "Sorry, I encountered an error responding to that.",
        },
      ]);
    } finally {
      setIsStreaming(false);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSendMessage(inputValue);
    }
  };

  return (
    <div className="flex flex-col h-full bg-slate-50 relative">
      {/* Header */}
      <header className="bg-white border-b border-slate-200 px-6 py-4 flex items-center justify-between shadow-sm z-10">
        <div className="flex items-center space-x-3">
          <div className="w-10 h-10 bg-slate-900 rounded-lg flex items-center justify-center text-white shadow-md">
            <i className="fa-solid fa-user-tie"></i>
          </div>
          <div>
            <h2 className="font-bold text-slate-800 text-sm md:text-base">{fileName}</h2>
            <p className="text-xs text-slate-500 capitalize">
               {responseStyle} Mode
            </p>
          </div>
        </div>
        <div className="flex space-x-2">
            <button
            onClick={() => setShowResumeModal(true)}
            className="text-xs md:text-sm font-medium text-blue-600 hover:bg-blue-50 px-3 py-2 rounded-lg transition-colors border border-transparent hover:border-blue-100"
            >
            <i className="fa-regular fa-file-lines mr-2"></i>View Resume
            </button>
            <button
            onClick={onBack}
            className="text-xs md:text-sm text-slate-500 hover:text-slate-800 px-3 py-2 rounded-lg hover:bg-slate-100 transition-colors"
            >
            <i className="fa-solid fa-arrow-left mr-1"></i> Exit
            </button>
        </div>
      </header>

      {/* Messages Area */}
      <div className="flex-1 overflow-y-auto p-4 space-y-6 scrollbar-hide">
        {messages.map((msg) => (
          <div
            key={msg.id}
            className={`flex w-full ${
              msg.role === "user" ? "justify-end" : "justify-start"
            }`}
          >
            <div
              className={`max-w-[90%] md:max-w-[70%] rounded-2xl px-5 py-4 shadow-sm ${
                msg.role === "user"
                  ? "bg-slate-800 text-white rounded-tr-sm"
                  : "bg-white border border-slate-200 text-slate-800 rounded-tl-sm"
              }`}
            >
              <FormattedText text={msg.text} />
              {msg.isStreaming && (
                 <div className="flex space-x-1 mt-2 h-4 items-center opacity-50">
                    <div className="w-2 h-2 bg-current rounded-full typing-dot"></div>
                    <div className="w-2 h-2 bg-current rounded-full typing-dot"></div>
                    <div className="w-2 h-2 bg-current rounded-full typing-dot"></div>
                 </div>
              )}
            </div>
          </div>
        ))}
        
        {/* Suggested Prompts */}
        {!isStreaming && messages.length < 5 && messages[messages.length - 1].role === "model" && (
            <div className="flex flex-wrap gap-2 mt-4 ml-1">
                {suggestions.map((s, i) => (
                    <button 
                        key={i}
                        onClick={() => handleSendMessage(s)}
                        className="text-xs md:text-sm bg-blue-50 text-blue-700 px-3 py-2 rounded-full hover:bg-blue-100 border border-blue-200 transition-colors"
                    >
                        {s}
                    </button>
                ))}
            </div>
        )}
        <div ref={messagesEndRef} />
      </div>

      {/* Input Area */}
      <div className="p-4 bg-white border-t border-slate-200">
        <div className="max-w-4xl mx-auto relative">
          <textarea
            value={inputValue}
            onChange={(e) => setInputValue(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="Ask a question about the candidate..."
            className="w-full pr-12 pl-5 py-4 bg-slate-100 border-0 rounded-xl focus:ring-2 focus:ring-blue-500 focus:bg-white transition-all resize-none shadow-inner"
            rows={1}
            style={{ minHeight: "60px", maxHeight: "150px" }}
          />
          <button
            onClick={() => handleSendMessage(inputValue)}
            disabled={!inputValue.trim() || isStreaming}
            className={`absolute right-3 bottom-3 p-2.5 rounded-lg transition-all ${
              inputValue.trim() && !isStreaming
                ? "bg-slate-800 text-white hover:bg-slate-700 shadow-md"
                : "bg-slate-200 text-slate-400 cursor-not-allowed"
            }`}
          >
            <i className="fa-solid fa-paper-plane"></i>
          </button>
        </div>
      </div>

      {/* Resume Modal */}
      {showResumeModal && (
        <div className="absolute inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4">
            <div className="bg-white rounded-xl shadow-2xl w-full max-w-3xl h-[85vh] flex flex-col animate-fade-in">
                <div className="flex justify-between items-center p-4 border-b border-slate-200">
                    <h3 className="font-bold text-lg text-slate-800">Uploaded Resume</h3>
                    <button onClick={() => setShowResumeModal(false)} className="text-slate-400 hover:text-slate-600">
                        <i className="fa-solid fa-xmark text-xl"></i>
                    </button>
                </div>
                <div className="flex-1 overflow-auto p-6 bg-slate-50 font-mono text-sm whitespace-pre-wrap text-slate-700">
                    {resumeText}
                </div>
            </div>
        </div>
      )}
    </div>
  );
};

// --- Main App Component ---
const App = () => {
  const [view, setView] = useState<AppState>("welcome");
  const [responseStyle, setResponseStyle] = useState<ResponseStyle>("crisp");
  const [resumeText, setResumeText] = useState<string>("");
  const [resumeName, setResumeName] = useState<string>("");

  const handleFileLoaded = (text: string, name: string) => {
    setResumeText(text);
    setResumeName(name);
  };

  const startChat = (style: ResponseStyle) => {
    setResponseStyle(style);
    setView("chat");
  };

  const reset = () => {
    setView("welcome");
    setResumeText("");
    setResumeName("");
  };

  return (
    <div className="h-full font-sans bg-slate-50">
      {view === "welcome" ? (
        <WelcomeScreen onStart={startChat} onFileLoaded={handleFileLoaded} />
      ) : (
        <ChatInterface 
            responseStyle={responseStyle} 
            resumeText={resumeText} 
            fileName={resumeName}
            onBack={reset} 
        />
      )}
    </div>
  );
};

const root = createRoot(document.getElementById("root")!);
root.render(<App />);