
import { GoogleGenAI, GenerateContentResponse } from "@google/genai";
import { Staff, Task, AllocationResult } from "../types";

/**
 * Generates insights about the current task allocation using Gemini AI.
 */
export async function getScheduleInsights(
  staff: Staff[],
  tasks: Task[],
  allocation: AllocationResult
): Promise<string> {
  const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });

  const prompt = `
    Act as a workforce management expert. 
    I have allocated ${tasks.length} tasks to ${staff.length} staff across 5 shifts (M, M1, A, A1, N).
    
    Allocation Summary:
    - Unassigned Tasks: ${allocation.unassignedTasks.length}
    - Total Staff: ${staff.length}
    - Zone Controllers: ${staff.filter(s => s.isZoneController).length}
    
    Analyze this distribution. Identify any potential bottlenecks, suggest improvements for fairness, and provide a brief summary of the efficiency. 
    Format the response in clean Markdown.
  `;

  try {
    const response: GenerateContentResponse = await ai.models.generateContent({
      model: 'gemini-3-flash-preview', // Suitable for Basic Text Tasks like summarization
      contents: prompt,
    });
    return response.text || "Could not generate insights.";
  } catch (error) {
    console.error("Gemini Error:", error);
    return "Error connecting to AI for insights.";
  }
}

/**
 * Handles conversational interaction with Gemini for schedule-related queries.
 */
export async function chatWithGemini(
  chatHistory: { role: 'user' | 'model'; parts: { text: string }[] }[],
  appContext: { staffCount: number; taskCount: number; unassignedCount: number; shifts: string[] }
): Promise<string> {
  const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });

  const systemInstruction = `You are the ShiftAssign Pro AI Assistant. 
  You help users manage workforce task allocations. 
  The app uses a Sequential Interleaved Rotation logic to assign tasks between shifts (M, M1, A, A1, N).
  It respects Zone Controller capacity caps (usually 12) and specific free-zone break windows.
  Current App Stats:
  - Total Staff: ${appContext.staffCount}
  - Total Tasks: ${appContext.taskCount}
  - Unassigned Tasks: ${appContext.unassignedCount}
  - Shifts: ${appContext.shifts.join(', ')}
  
  Be helpful, concise, and professional. If users ask about the allocation logic, explain the interleaved rotation fairness.`;

  try {
    const response: GenerateContentResponse = await ai.models.generateContent({
      model: 'gemini-3-pro-preview', // Better for complex reasoning and maintaining multi-turn chat context
      contents: chatHistory,
      config: {
        systemInstruction,
      },
    });
    return response.text || "I'm sorry, I couldn't process that request.";
  } catch (error) {
    console.error("Chatbot Error:", error);
    return "I encountered an error while processing your request. Please try again.";
  }
}
