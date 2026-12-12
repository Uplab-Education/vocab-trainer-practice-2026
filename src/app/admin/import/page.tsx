"use client";

import { useState } from "react";
import Link from "next/link";
import { PageHeader } from "@/components/ui/page-header";
import Papa from "papaparse";
import { validateHeaders, extractValidRows, type ParsedRow } from "@/features/admin/csv-logic";
import { importWordSet } from "@/app/admin/actions";

const fieldClasses =
  "mt-2 block w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500";

export default function ImportPreviewPage() {
  const [rows, setRows] = useState<ParsedRow[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [fileName, setFileName] = useState<string | null>(null);
  const [title, setTitle] = useState("");
  const [category, setCategory] = useState("");
  const [difficulty, setDifficulty] = useState("");
  const [isSaving, setIsSaving] = useState(false);

  /*Saves the previewed rows as a new private set of the teacher. A saved set redirects to /admin,
    a rejected one comes back with the reason*/
  const handleImport = async () => {
    if (!title.trim() || !category.trim() || !difficulty) {
      setError("Fill in the title, category and difficulty of the new set.");
      return;
    }
    setError(null);
    setIsSaving(true);
    try {
      const result = await importWordSet({ title: title.trim(), category: category.trim(), difficulty, rows });
      /*After the redirect of a saved set the call ends without a result*/
      if (result) {
        setError(result.error);
      }
    } finally {
      setIsSaving(false);
    }
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setFileName(file.name);
    setError(null);
    setRows([]);

    /*Read the file as text and parse it into structured data*/
    const reader = new FileReader();
    reader.onload = (event) => {
      let text = event.target?.result as string;
      /*Clean up the CSV text by removing spaces after commas before quotes to ensure proper parsing*/
      text = text.replace(/,\s+"/g, ',"'); 
      parseCSV(text);
    };
    reader.onerror = () => {
      setError("Failed to read the file.");
    };
    reader.readAsText(file);
  };

  const parseCSV = (text: string) => {
    /*Parse the CSV text using Papa Parse to correctly handle quotes and commas*/
    const parsed = Papa.parse<string[]>(text, {
      skipEmptyLines: true,
    });
    const rowsData = parsed.data;
    
    if (rowsData.length < 2) {
      setError("The CSV file is empty or missing data rows.");
      return;
    }

    /* Use the extracted, tested logic for header validation */
    const { isValid, englishIdx, ukrainianIdx } = validateHeaders(rowsData[0]);

    if (!isValid) {
      setError("Invalid file structure. Required columns 'English' and 'Ukrainian' are missing.");
      return;
    }

    /* Use the extracted, tested logic to get structured rows */
    // rowsData.slice(1) skips the header row
    const parsedData = extractValidRows(rowsData.slice(1), englishIdx, ukrainianIdx);
    setRows(parsedData);
  };

  return (
    <div className="mx-auto max-w-4xl px-4 py-8">
      <Link href="/admin" className="mb-6 inline-block text-sm font-medium text-blue-600 hover:underline">
        &larr; Back to Admin Dashboard
      </Link>
      
      <PageHeader
        eyebrow="Admin"
        title="Import Word Set"
        description="Upload a CSV file with the columns English and Ukrainian. The words become a new private set that you can share with a group."
      />

      <div className="mt-8 rounded-lg border border-slate-200 bg-white p-6 shadow-sm">
        <label className="block text-sm font-medium text-slate-900 mb-2">
          Select CSV File
        </label>
        <input
          type="file"
          accept=".csv"
          onChange={handleFileUpload}
          className="block w-full text-sm text-slate-500 file:mr-4 file:rounded-md file:border-0 file:bg-slate-900 file:px-4 file:py-2 file:text-sm file:font-semibold file:text-white hover:file:bg-slate-800"
        />
        
        {fileName && (
          <p className="mt-2 text-xs text-slate-500">Selected file: {fileName}</p>
        )}
      </div>

      {/*Validation Errors*/}
      {error && (
        <div className="mt-6 rounded-md border border-red-200 bg-red-50 p-4 text-sm text-red-700">
          <strong>Error:</strong> {error}
        </div>
      )}

      {/*Preview Table*/}
      {rows.length > 0 && (
        <div className="mt-8">
          <h3 className="mb-4 text-lg font-semibold text-slate-900">Preview Data ({rows.length} words)</h3>
          <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white shadow-sm">
            <table className="min-w-full divide-y divide-slate-200">
              <thead className="bg-slate-50">
                <tr>
                  <th scope="col" className="px-6 py-3 text-left text-xs font-semibold uppercase tracking-wider text-slate-500">English Word</th>
                  <th scope="col" className="px-6 py-3 text-left text-xs font-semibold uppercase tracking-wider text-slate-500">Ukrainian Translation</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 bg-white">
                {rows.map((row, index) => (
                  <tr key={index} className="hover:bg-slate-50">
                    <td className="whitespace-nowrap px-6 py-4 text-sm font-medium text-slate-900">{row.englishWord}</td>
                    <td className="whitespace-nowrap px-6 py-4 text-sm text-slate-600">{row.ukrainianTranslation}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          
          <div className="mt-6 grid grid-cols-1 gap-4 rounded-lg border border-slate-200 bg-white p-6 shadow-sm sm:grid-cols-3">
            <label className="block text-sm font-medium text-slate-900">
              Set title
              <input className={fieldClasses} value={title} onChange={(e) => setTitle(e.target.value)} />
            </label>
            <label className="block text-sm font-medium text-slate-900">
              Category
              <input className={fieldClasses} value={category} onChange={(e) => setCategory(e.target.value)} />
            </label>
            <label className="block text-sm font-medium text-slate-900">
              Difficulty
              <select className={`${fieldClasses} bg-white`} value={difficulty} onChange={(e) => setDifficulty(e.target.value)}>
                <option value="" disabled>Select difficulty</option>
                <option value="easy">Easy</option>
                <option value="medium">Medium</option>
                <option value="hard">Hard</option>
              </select>
            </label>
          </div>

          <div className="mt-6 flex justify-end">
             <button
                className="rounded-md bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-blue-500 disabled:opacity-60"
                disabled={isSaving}
                onClick={handleImport}
             >
                {isSaving ? "Importing..." : "Import as new set"}
             </button>
          </div>
        </div>
      )}
    </div>
  );
}