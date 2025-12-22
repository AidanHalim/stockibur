export default function Loading() {
    return (
        <div className="flex h-[50vh] w-full items-center justify-center">
            <div className="flex flex-col items-center gap-4">
                {/* Simple spinner */}
                <div className="h-8 w-8 animate-spin rounded-full border-2 border-zinc-700 border-t-zinc-200" />
                <p className="text-sm text-zinc-500 animate-pulse">Loading data...</p>
            </div>
        </div>
    );
}