/*One answered word of the session, as the student saw it*/
export type WordResult = {
  wordId: string;
  prompt: string;
  answer: string;
  correctAnswer: string;
  isCorrect: boolean;
};

const HEADER = "px-4 py-3 text-xs font-semibold uppercase tracking-wider text-slate-500";

export function WordResultsTable({ results }: { results: WordResult[] }) {
  return (
    <div className="mb-8 overflow-hidden rounded-lg border border-slate-200 bg-white shadow-sm">
      <div className="overflow-x-auto">
        <table className="min-w-full divide-y divide-slate-200">
          <thead className="bg-slate-50">
            <tr>
              <th scope="col" className={`${HEADER} text-left`}>Word</th>
              <th scope="col" className={`${HEADER} text-left`}>Your answer</th>
              <th scope="col" className={`${HEADER} text-left`}>Correct answer</th>
              <th scope="col" className={`${HEADER} text-center`}>Result</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200">
            {results.map((result) => (
              <tr key={result.wordId} className="hover:bg-slate-50">
                <td className="px-4 py-3 text-sm font-medium text-slate-900">{result.prompt}</td>
                <td className={`px-4 py-3 text-sm font-medium ${result.isCorrect ? "text-green-600" : "text-red-600"}`}>
                  {result.answer}
                </td>
                <td className="px-4 py-3 text-sm text-slate-600">{result.correctAnswer}</td>
                <td className="px-4 py-3 text-center text-sm">
                  {result.isCorrect ? (
                    <span className="inline-flex rounded-full bg-green-100 px-2 text-xs font-semibold leading-5 text-green-800">Correct</span>
                  ) : (
                    <span className="inline-flex rounded-full bg-red-100 px-2 text-xs font-semibold leading-5 text-red-800">Incorrect</span>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
