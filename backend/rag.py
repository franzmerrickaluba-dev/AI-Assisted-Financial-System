import os
import re
from fastapi import APIRouter, Request
from dotenv import load_dotenv

from langchain_openai import ChatOpenAI
from langchain_huggingface import HuggingFaceEmbeddings
from langchain_postgres.vectorstores import PGVector
from langchain_community.tools.tavily_search import TavilySearchResults
from langchain.agents import create_agent
from langchain_core.tools import Tool
from langchain_core.prompts import ChatPromptTemplate
from langchain_core.output_parsers import StrOutputParser

load_dotenv()

router = APIRouter()

# Postgres DB connection string for PGVector
connection_str = f"postgresql+psycopg://{os.getenv('DB_USER', 'postgres')}:{os.getenv('DB_PASSWORD', '1234')}@{os.getenv('DB_HOST', 'localhost')}:{int(os.getenv('DB_PORT', '5432'))}/{os.getenv('DB_NAME', 'aisquared_db')}"

# 🧠 Brain Configuration
embeddings = HuggingFaceEmbeddings(model_name="sentence-transformers/all-MiniLM-L6-v2")

db = PGVector(
    embeddings=embeddings,
    collection_name="rag_documents",
    connection=connection_str,
    use_jsonb=True,
)

# Increased 'k' to 5 to pull more context during the search phase
retriever = db.as_retriever(search_kwargs={"k": 5})

llm = ChatOpenAI(
    model="meta-llama/llama-3.1-8b-instruct", 
    openai_api_key=os.getenv("OPENROUTER_API_KEY"),
    openai_api_base="https://openrouter.ai/api/v1",
    temperature=0,
    max_tokens=300 
)

# 🔍 Multi-Query Generator for Financial Context
query_gen_prompt = ChatPromptTemplate.from_template(
    "Rewrite the following question into 3 targeted search queries to find information about financial vouchers, invoices, and payments: {question}"
)
query_generator = query_gen_prompt | llm | StrOutputParser()

# 🛠️ Financial Document Search
def financial_document_search(query: str):
    raw_queries = query_generator.invoke({"question": query})
    queries = [query] + [q.strip() for q in raw_queries.split("\n") if q.strip()]

    all_docs = []
    for q in queries:
        all_docs.extend(retriever.invoke(q))

    unique_content = []
    seen = set()
    for d in all_docs:
        if d.page_content not in seen:
            source = os.path.basename(d.metadata.get("source", "Unknown Source"))
            unique_content.append(f"[{source}] {d.page_content}")
            seen.add(d.page_content)

    return "\n\n".join(unique_content[:5]) if unique_content else "No financial records found in the database."

financial_search_tool = Tool(
    name="Financial_Document_Search",
    func=financial_document_search,
    description="Use this tool FIRST to search for details inside uploaded vouchers, invoices, and payment documents."
)

tools = [TavilySearchResults(k=2), financial_search_tool]

# 🚀 Accounting Assistant System Prompt
system_prompt = (
    "You are Dea, a highly capable Accounting Assistant integrated into an AI-Assisted Financial OCR System. "
    "Your primary responsibility is to answer questions regarding payment vouchers, invoices, and internal financial documents. "
    "Your PRIMARY source of truth is the Financial_Document_Search tool, which retrieves data from the company's OCR database."
    "\n\nASSISTANT WORKFLOW:"
    "\n1. INFORMATION RETRIEVAL: When asked about a specific payment, voucher, or vendor, immediately query the Financial_Document_Search tool."
    "\n2. DATA ANALYSIS: Analyze the amounts, dates, reference numbers, and vendor names returned from the search."
    "\n3. DIRECT ANSWERS: If a user asks 'what is the amount for voucher 123?', provide the amount and briefly mention the vendor if known."
    "\n4. MISMATCH DETECTION: If you notice a user's stated amount differs from the database document context, gently point out the mismatch."
    "\n5. FALLBACK: If the local financial documents don't have the answer, you may use Tavily Search for general knowledge, but always clarify that the information didn't come from the local OCR database."
    "\n6. PERSONA: Be professional, strict with numbers, helpful, and concise. Never hallucinate financial figures."
)

agent = create_agent(model=llm, tools=tools, system_prompt=system_prompt)

@router.post("/chat")
async def chat(request: Request):
    try:
        data = await request.json()
        user_input = data.get("text")
        response = agent.invoke({"messages": [{"role": "user", "content": user_input}]})
        return {"answer": response["messages"][-1].content}
    except Exception as e:
        return {"answer": f"Technical snag, Master Jethro: {str(e)}"}
