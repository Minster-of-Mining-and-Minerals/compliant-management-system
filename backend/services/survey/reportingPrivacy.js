"use strict";

// Individual responses need a stricter threshold than aggregate dashboards.
const MIN_RESPONSE_GROUP_SIZE = 5;

const hasSensitiveAnswer = (question) =>
  Boolean(question.sensitive) ||
  (Array.isArray(question.children) && question.children.some(hasSensitiveAnswer));

const reportingDefinition = (definition, forExport = false) => {
  const { workflows, ...report } = definition;
  return {
    ...report,
    sections: (report.sections || []).map((section) => ({
      ...section,
      questions: (section.questions || []).filter(
        (question) => !hasSensitiveAnswer(question) &&
          (!forExport || question.includeInExport !== false),
      ),
    })),
  };
};

const reportableSectors = (counts) =>
  counts.filter((group) => Number(group.count) >= MIN_RESPONSE_GROUP_SIZE)
    .map((group) => group.sector_node_id ?? null);

const filterIndividualResponses = (responses) => {
  const counts = new Map();
  for (const response of responses) {
    const sector = response.sector_node_id ?? null;
    counts.set(sector, (counts.get(sector) || 0) + 1);
  }
  return responses.filter(
    (response) => counts.get(response.sector_node_id ?? null) >= MIN_RESPONSE_GROUP_SIZE,
  );
};

module.exports = {
  MIN_RESPONSE_GROUP_SIZE,
  reportingDefinition,
  reportableSectors,
  filterIndividualResponses,
};
