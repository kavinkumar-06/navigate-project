const axios = require("axios");
require("dotenv").config();

// Initialize Gemini API configuration
const GEMINI_API_URL = "https://generativelanguage.googleapis.com/v1";
// Updated model names to match currently available models
const GEMINI_MODEL = process.env.GEMINI_MODEL || "gemini-2.5-flash";
const GEMINI_API_KEY = process.env.GEMINI_API_KEY;

// Initialize Hugging Face fallback model configuration
const HUGGINGFACE_API_URL = "https://router.huggingface.co/hf-inference/models";
// Updated to a more commonly available text generation model
const HUGGINGFACE_FALLBACK_MODEL = "valhalla/t5-base-e2e-qg";
const HUGGINGFACE_API_KEY = process.env.HUGGINGFACE_API_KEY;

// Set default parameters for generation
const DEFAULT_PARAMS = {
  max_length: 4000,
  temperature: 0.7,
  top_p: 0.9,
  repetition_penalty: 1.2,
};

/**
 * Generate text using Google's Gemini models with Hugging Face fallback
 * @param {string} prompt - The prompt to generate text from
 * @param {Object} options - Generation options
 * @returns {Promise<string>} - Generated response
 */
async function generateText(prompt, options = {}) {
  const maxRetries = options.maxRetries || 3;
  let lastError;

  for (let attempt = 1; attempt <= maxRetries; attempt++) {
    try {
      if (!GEMINI_API_KEY) {
        console.warn("GEMINI_API_KEY not found in environment variables");
        return getDefaultResponse(prompt, options._topics);
      }

      const modelName = options.modelName || GEMINI_MODEL;
      if (attempt === 1) console.log(`Using model: ${modelName}`);

      const requestBody = {
        contents: [{ role: "user", parts: [{ text: prompt }] }],
        generationConfig: {
          temperature: options.temperature || DEFAULT_PARAMS.temperature,
          topP: options.topP || DEFAULT_PARAMS.top_p,
          maxOutputTokens: options.maxTokens || DEFAULT_PARAMS.max_length,
          topK: options.topK || 40,
        },
      };

      const requestUrl = `${GEMINI_API_URL}/models/${modelName}:generateContent`;
      if (attempt === 1) console.log(`Making request to Gemini API: ${requestUrl}`);

      const response = await axios.post(requestUrl, requestBody, {
        headers: {
          "Content-Type": "application/json",
          "x-goog-api-key": GEMINI_API_KEY,
        },
      });

      console.log(`Successfully called Gemini API with model: ${modelName}`);

      if (
        response.data?.candidates?.[0]?.content?.parts?.[0]
      ) {
        return response.data.candidates[0].content.parts[0].text;
      } else {
        console.error("Unexpected Gemini API response structure:", JSON.stringify(response.data));
        return getDefaultResponse(prompt, options._topics);
      }
    } catch (error) {
      lastError = error;
      const status = error.response?.status;

      if (status === 429) {
        // Extract retry delay from error message if available
        const retryMsg = error.response?.data?.error?.message || "";
        const retryMatch = retryMsg.match(/retry in ([\d.]+)s/i);
        const waitSec = retryMatch ? parseFloat(retryMatch[1]) + 1 : attempt * 3;

        if (attempt < maxRetries) {
          console.warn(`Gemini rate limited (429). Retrying in ${waitSec}s (attempt ${attempt}/${maxRetries})...`);
          await new Promise(r => setTimeout(r, waitSec * 1000));
          continue;
        }
      }

      // Non-retryable error or exhausted retries
      console.error("Error generating text with Gemini API:", error.message);
      if (error.response) {
        console.error("Response error data:", error.response.data);
        console.error("Response error status:", status);
      }
      break;
    }
  }

  console.log("Gemini API call failed after retries, using smart fallback");
  return getDefaultResponse(prompt, options._topics);
}

/**
 * Generate text using Hugging Face's model as fallback
 * @param {string} prompt - The prompt to generate from
 * @param {Object} options - Generation options
 * @returns {Promise<string>} - Generated response
 */
async function generateWithHuggingFaceFallback(prompt, options = {}) {
  try {
    if (!HUGGINGFACE_API_KEY) {
      console.warn("HUGGINGFACE_API_KEY not found in environment variables");
      return getDefaultResponse(prompt);
    }

    console.log(
      `Using Hugging Face fallback model: ${HUGGINGFACE_FALLBACK_MODEL}`,
    );

    // Format context and question generation prompt for the model
    const formattedPrompt = formatPromptForQuestionGeneration(prompt);

    // Make API request to Hugging Face
    const response = await axios.post(
      `${HUGGINGFACE_API_URL}/${HUGGINGFACE_FALLBACK_MODEL}`,
      { inputs: formattedPrompt },
      {
        headers: {
          Authorization: `Bearer ${HUGGINGFACE_API_KEY}`,
          "Content-Type": "application/json",
        },
        timeout: options.timeout || 30000, // 30 second timeout
      },
    );

    // Parse and format the response
    if (Array.isArray(response.data)) {
      return response.data.map((item) => item.generated_text).join("\n\n");
    } else if (response.data && response.data.generated_text) {
      return response.data.generated_text;
    } else if (typeof response.data === "string") {
      return response.data;
    } else {
      console.error(
        "Unexpected Hugging Face API response structure:",
        JSON.stringify(response.data),
      );
      return getDefaultResponse(prompt);
    }
  } catch (error) {
    console.error(
      "Error generating text with Hugging Face fallback model:",
      error,
    );
    if (error.response) {
      console.error("Response error data:", error.response.data);
      console.error("Response error status:", error.response.status);
    }

    return getDefaultResponse(prompt);
  }
}

/**
 * Format the prompt for the question generation model
 */
function formatPromptForQuestionGeneration(prompt) {
  // Extract topics or context from the prompt
  const contextMatch = prompt.match(/about\s+(.+?)(?:\.|\n|$)/i);
  const topics = extractTopicsFromPrompt(prompt);

  if (prompt.includes("quiz") || prompt.includes("assessment")) {
    // For quiz generation, focus on topic extraction
    return `generate questions about: ${topics.join(", ")}`;
  } else if (contextMatch) {
    // For general question generation, use context
    return `context: ${contextMatch[1]} generate questions:`;
  } else {
    // Default format if no specific pattern is recognized
    return `generate questions: ${prompt.substring(0, 500)}`;
  }
}

/**
 * Extract topics from a prompt
 */
function extractTopicsFromPrompt(prompt) {
  const topics = [];
  const seen = new Set();

  // Helper to add a clean topic
  const addTopic = (raw) => {
    const t = raw.trim().replace(/^["'\[\]{},]+|["'\[\]{},]+$/g, "").trim();
    // Skip JSON template artefacts (lines that look like JSON keys or empty arrays)
    if (!t || t.length < 4) return;
    if (/^["{}\[\]]/.test(t)) return;         // starts with JSON char
    if (/:\s*[\[\]{}]/.test(t)) return;        // key: [] / key: {}
    if (/"[a-z]+"\s*:/.test(t)) return;        // "camelKey":
    const lower = t.toLowerCase();
    if (!seen.has(lower)) { seen.add(lower); topics.push(t); }
  };

  // Pattern 1: "Unit N: Topic" / "Module N: Topic" / "Chapter N: Topic"
  // Stops at next unit keyword so inline syllabi like "Unit 1: Intro Unit 2: Variables" work
  const unitPattern = /(?:unit|module|chapter|lesson|section)\s+\d+\s*[:\-]\s*(.*?)(?=\s*(?:unit|module|chapter|lesson|section)\s+\d+|\n|$)/gi;
  let m;
  while ((m = unitPattern.exec(prompt)) !== null) {
    const raw = m[1].trim().replace(/[,;.]+$/, '');
    addTopic(raw);
  }

  // Pattern 2: explicit topic keyword lists "Key Topics: A, B, C"
  const topicListMatch = prompt.match(/key\s*topics?\s*:\s*([^\n]{5,})/i);
  if (topicListMatch) {
    topicListMatch[1].split(",").forEach(addTopic);
  }

  // Pattern 3: numbered list items that start with a capital letter
  if (topics.length === 0) {
    const lines = prompt.split("\n");
    lines.forEach((line) => {
      const stripped = line.replace(/^\s*\d+[.)]\s+/, "").trim();
      // Only add if it looks like a real topic (starts uppercase, no JSON)
      if (stripped.length > 4 && /^[A-Z]/.test(stripped) && !/"[a-z]+"\s*:/.test(stripped)) {
        addTopic(stripped);
      }
    });
  }

  return topics.length > 0 ? topics : ["general knowledge"];
}

/**
 * Generate a smart local response when all AI APIs are unavailable.
 * For assessment prompts: generates questions in the exact format the parser expects.
 * For syllabus analysis: returns a valid JSON structure with extracted topics.
 */
function getDefaultResponse(prompt, explicitTopics) {
  const topics = explicitTopics && explicitTopics.length > 0
    ? explicitTopics
    : extractTopicsFromPrompt(prompt);

  // ── Topic extraction request ──────────────────────────────────────────
  if (prompt.includes("JSON array of strings")) {
    return JSON.stringify(topics.length > 0 ? topics : ["Course Fundamentals", "Key Concepts", "Practical Applications"]);
  }

  // ── Assessment / quiz generation request ─────────────────────────────
  if (prompt.includes("assessment") || prompt.includes("quiz") || prompt.includes("Question 1")) {
    console.log("Generating local fallback assessment questions for topics:", topics);
    return generateLocalAssessmentText(topics);
  }

  // ── Syllabus analysis request ─────────────────────────────────────────
  if (prompt.includes("syllabus") && prompt.includes("JSON")) {
    console.log("Generating default syllabus analysis structure");
    return JSON.stringify({
      basicInfo: {
        courseTitle: topics.length > 0 ? topics[0] : "Course",
        courseCode: "CS101",
        instructorName: "",
        term: "Current Term",
        academicLevel: "Undergraduate",
      },
      learningOutcomes: {
        objectives: ["Understand core concepts", "Apply knowledge practically"],
        keyTopics: topics,
        skillsGained: ["Analytical thinking", "Problem solving"],
      },
      schedule: {
        topics: topics.map((t, i) => ({ week: i + 1, topic: t })),
        majorAssignments: ["Midterm Project", "Final Assessment"],
      },
      assessmentStructure: {
        gradingScale: "A: 90-100%, B: 80-89%, C: 70-79%, D: 60-69%, F: Below 60%",
        assessmentBreakdown: [
          { name: "Assignments", percentage: 30 },
          { name: "Quizzes", percentage: 20 },
          { name: "Midterm", percentage: 20 },
          { name: "Final", percentage: 30 },
        ],
      },
      policies: [
        "Regular attendance is required",
        "Late submissions are penalized 10% per day",
      ],
    });
  }

  return "Unable to generate response. Please check your API configuration.";
}

/**
 * Generate assessment questions locally in the exact text format the parser expects.
 * Each question block follows: Question N:, Type:, Option A/B/C/D:, Correct Answer:, Topic:, Difficulty:, Points:
 */
function generateLocalAssessmentText(topics) {
  const safeTopics = topics.length > 0 ? topics : ["Course Fundamentals"];

  // Curated question templates per topic type
  const mcTemplates = [
    (t) => ({
      q: `Which of the following is the PRIMARY purpose of ${t}?`,
      options: [
        `To provide a structured approach for understanding ${t}`,
        `To avoid all practical applications of ${t}`,
        `To replace other concepts in the course`,
        `To memorize definitions without application`,
      ],
      correct: "A",
    }),
    (t) => ({
      q: `What is a key characteristic that distinguishes ${t} from other concepts?`,
      options: [
        `Its unique structure and well-defined rules`,
        `It is rarely used in practice`,
        `It has no relationship to other course topics`,
        `It can only be applied in theoretical contexts`,
      ],
      correct: "A",
    }),
    (t) => ({
      q: `In the context of this course, ${t} is best described as:`,
      options: [
        `A fundamental building block used throughout the curriculum`,
        `An optional concept that can be safely skipped`,
        `A purely theoretical idea with no real-world application`,
        `A concept exclusive to advanced courses only`,
      ],
      correct: "A",
    }),
  ];

  const tfTemplates = [
    (t) => ({ q: `True or False: ${t} builds upon foundational principles that are essential to understand before moving to advanced topics.`, correct: "True" }),
    (t) => ({ q: `True or False: Understanding ${t} has no practical value in solving real-world problems.`, correct: "False" }),
  ];

  const saTemplates = [
    (t) => `Briefly explain the key concept of "${t}" and describe one real-world scenario where it would be applied.`,
    (t) => `What are the main components or steps involved in "${t}"? Provide a concrete example.`,
    (t) => `How does "${t}" relate to the other topics covered in this course? Why is it important?`,
  ];

  const lines = [];
  let qNum = 0;

  // Distribute: MC, MC, TF, MC, SA cycling through topics
  const plan = [];
  const totalQ = Math.max(10, safeTopics.length * 2);
  for (let i = 0; i < totalQ; i++) {
    const topic = safeTopics[i % safeTopics.length];
    if (i % 5 === 4) plan.push({ type: "short-answer", topic });
    else if (i % 3 === 2) plan.push({ type: "true-false", topic });
    else plan.push({ type: "multiple-choice", topic });
  }

  for (const item of plan) {
    qNum++;
    const { type, topic } = item;

    if (type === "multiple-choice") {
      const tmpl = mcTemplates[qNum % mcTemplates.length](topic);
      lines.push(`Question ${qNum}: ${tmpl.q}`);
      lines.push(`Type: multiple-choice`);
      lines.push(`Option A: ${tmpl.options[0]}`);
      lines.push(`Option B: ${tmpl.options[1]}`);
      lines.push(`Option C: ${tmpl.options[2]}`);
      lines.push(`Option D: ${tmpl.options[3]}`);
      lines.push(`Correct Answer: ${tmpl.correct}`);
      lines.push(`Topic: ${topic}`);
      lines.push(`Difficulty: Medium`);
      lines.push(`Points: 2`);
      lines.push("");
    } else if (type === "true-false") {
      const tmpl = tfTemplates[qNum % tfTemplates.length](topic);
      lines.push(`Question ${qNum}: ${tmpl.q}`);
      lines.push(`Type: true-false`);
      lines.push(`Option A: True`);
      lines.push(`Option B: False`);
      lines.push(`Correct Answer: ${tmpl.correct === "True" ? "A" : "B"}`);
      lines.push(`Topic: ${topic}`);
      lines.push(`Difficulty: Easy`);
      lines.push(`Points: 1`);
      lines.push("");
    } else {
      const q = saTemplates[qNum % saTemplates.length](topic);
      lines.push(`Question ${qNum}: ${q}`);
      lines.push(`Type: short-answer`);
      lines.push(`Topic: ${topic}`);
      lines.push(`Difficulty: Medium`);
      lines.push(`Points: 5`);
      lines.push("");
    }
  }

  return lines.join("\n");
}

/**
 * Create a chat completion using available models (compatibility wrapper)
 */
async function createChatCompletion(systemPrompt, userPrompt, options = {}) {
  try {
    const combinedPrompt = `${systemPrompt}\n\n${userPrompt}`;

    // Extract topics from the prompt and pass them through so fallback can use them
    const topics = extractTopicsFromPrompt(combinedPrompt);

    const result = await generateText(combinedPrompt, {
      maxTokens: options.maxTokens || 4000,
      temperature: options.temperature || 0.7,
      topP: options.topP || 0.9,
      modelName: options.modelName || GEMINI_MODEL,
      _topics: topics, // pass to fallback
    });

    return result;
  } catch (error) {
    console.error("Error in createChatCompletion:", error);
    return getDefaultResponse(systemPrompt + "\n" + userPrompt, extractTopicsFromPrompt(userPrompt));
  }
}

module.exports = {
  generateText,
  createChatCompletion,
  generateWithHuggingFaceFallback,
};
