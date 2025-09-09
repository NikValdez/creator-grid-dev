import { ExternalLink, Globe } from "lucide-react";

import { motion } from "framer-motion";

interface Source {
  id: number;
  title: string;
  url: string;
  snippet: string;
}

interface SourcesDisplayProps {
  sources: Source[];
  searchQueries: string[];
}

export const SourcesDisplay = ({
  sources,
  searchQueries,
}: SourcesDisplayProps) => {
  // Always show the sources section when search queries exist, even if sources are empty
  const hasSearchQueries = searchQueries && searchQueries.length > 0;
  const hasSources = sources && sources.length > 0;

  if (!hasSearchQueries && !hasSources) {
    return null;
  }

  const getDisplayTitle = (source: Source) => {
    // Extract domain from URL for cleaner display
    try {
      const url = new URL(source.url);
      const domain = url.hostname.replace("www.", "");

      // If title is generic or missing, use domain
      if (
        !source.title ||
        source.title === `Source ${source.id}` ||
        source.title.length < 10
      ) {
        return domain;
      }

      // Truncate long titles
      return source.title.length > 60
        ? `${source.title.substring(0, 57)}...`
        : source.title;
    } catch {
      return source.title || `Source ${source.id}`;
    }
  };

  const getDomainFromUrl = (url: string) => {
    try {
      const urlObj = new URL(url);
      return urlObj.hostname.replace("www.", "");
    } catch {
      return "Unknown source";
    }
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      className="bg-gray-50 dark:bg-gray-900/50 border border-gray-200 dark:border-gray-800 rounded-lg p-4 mt-4"
    >
      <div className="flex items-start gap-3">
        <Globe className="w-5 h-5 text-gray-600 dark:text-gray-400 mt-0.5 flex-shrink-0" />
        <div className="flex-1">
          <h4 className="font-medium text-gray-900 dark:text-gray-100 mb-3">
            Sources
          </h4>

          <div className="flex flex-col gap-2">
            {hasSources ? (
              sources.map((source, index) => {
                const isClickableLink = source.url && source.url !== "#";
                const Component = isClickableLink ? motion.a : motion.div;
                const componentProps = isClickableLink
                  ? {
                      href: source.url,
                      target: "_blank",
                      rel: "noopener noreferrer",
                    }
                  : {};

                return (
                  <Component
                    key={source.id}
                    {...componentProps}
                    initial={{ opacity: 0, x: -10 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{ delay: index * 0.1 }}
                    whileHover={isClickableLink ? { scale: 1.01 } : {}}
                    className={`group flex items-center gap-3 p-3 bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-lg transition-all duration-200 ${
                      isClickableLink
                        ? "hover:border-blue-300 dark:hover:border-blue-600 hover:shadow-sm cursor-pointer"
                        : ""
                    }`}
                  >
                    <div className="flex-shrink-0 w-6 h-6 bg-blue-100 dark:bg-blue-900/30 text-blue-600 dark:text-blue-400 rounded-full flex items-center justify-center text-xs font-medium">
                      {source.id}
                    </div>

                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2">
                        <p
                          className={`text-sm font-medium text-gray-900 dark:text-gray-100 truncate transition-colors ${
                            isClickableLink
                              ? "group-hover:text-blue-600 dark:group-hover:text-blue-400"
                              : ""
                          }`}
                        >
                          {getDisplayTitle(source)}
                        </p>
                        {isClickableLink && (
                          <ExternalLink className="w-3 h-3 text-gray-400 group-hover:text-blue-500 flex-shrink-0 opacity-0 group-hover:opacity-100 transition-all" />
                        )}
                      </div>
                      <p className="text-xs text-gray-500 dark:text-gray-400 truncate">
                        {isClickableLink
                          ? getDomainFromUrl(source.url)
                          : source.snippet}
                      </p>
                    </div>
                  </Component>
                );
              })
            ) : (
              <div className="p-3 bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-lg">
                <p className="text-sm text-gray-600 dark:text-gray-400">
                  Search was performed but detailed source links are not
                  available. The AI used web search results to generate factual,
                  up-to-date hooks.
                </p>
              </div>
            )}
          </div>

          {searchQueries.length > 0 && (
            <div className="mt-4 pt-3 border-t border-gray-200 dark:border-gray-700">
              <div className="text-xs text-gray-600 dark:text-gray-400">
                <span className="font-medium">Search queries used: </span>
                <span className="italic">{searchQueries.join(", ")}</span>
              </div>
            </div>
          )}
        </div>
      </div>
    </motion.div>
  );
};
