import { unstable_cache } from "next/cache";
import { prisma } from "@/lib/prisma";
import { formatAddress, normalizeText, parseRecordId } from "@/lib/utils";
import { academicLevelOptions, isAcademicLevelAllowedForProgram } from "@/lib/academic-levels";
import type { AdmissionLastSchool, AdmissionLastSchoolsResult } from "@/lib/last-schools/types";
import { hasCompleteLastSchoolIdentity, lastSchoolIdentityKey } from "./last-school-identity";
import { addressSelect, schoolDetailsSelect } from "./records";
import type { AdmissionBranchesResult, AdmissionProgramOptionsResult } from "@/lib/types/admission";
import type { ProgramOption } from "@/lib/types/catalog";

const branchSelect = {
  id: true,
  slug: true,
  title: true,
  image: true,
  phone: true,
  facebookText: true,
  mapLink: true,
  address: {
    select: addressSelect,
  },
} as const;

const programTypeOrder = new Map(
  ["Bachelor", "SeniorHigh", "Associate"].map((value, index) => [value, index])
);

function sortPrograms(left: ProgramOption, right: ProgramOption) {
  const typeDifference =
    (programTypeOrder.get(left.programType) ?? Number.MAX_SAFE_INTEGER) -
    (programTypeOrder.get(right.programType) ?? Number.MAX_SAFE_INTEGER);

  if (typeDifference !== 0) {
    return typeDifference;
  }

  return left.label.localeCompare(right.label);
}

const getCachedBranches = unstable_cache(
  async () => {
    const branches = await prisma.branch.findMany({
      orderBy: {
        title: "asc",
      },
      select: branchSelect,
    });

    return branches.map(({ id, slug, address, ...branch }) => ({
      ...branch,
      id: id.toString(),
      code: slug,
      address,
      formattedAddress: formatAddress(address),
    }));
  },
  ["admission-branches"],
  {
    revalidate: 300,
  }
);

export async function getAdmissionBranches(): Promise<AdmissionBranchesResult> {
  try {
    return {
      branches: await getCachedBranches(),
    };
  } catch (error) {
    console.error("Failed to fetch branches:", error);

    return {
      branches: [],
      error: "Failed to fetch branches.",
    };
  }
}

export async function getAdmissionProgramOptions(
  branchId: string
): Promise<AdmissionProgramOptionsResult> {
  const id = parseRecordId(normalizeText(branchId), { maxDigits: 19 });
  if (id === null) {
    return {
      programs: [],
      error: "A valid branchId is required.",
    };
  }

  try {
    const branch = await prisma.branch.findUnique({
      where: {
        id,
      },
      select: {
        id: true,
        slug: true,
        title: true,
        branchPrograms: {
          select: {
            program: {
              select: {
                id: true,
                code: true,
                label: true,
                programType: true,
              },
            },
          },
        },
      },
    });

    if (!branch) {
      return {
        programs: [],
        error: "Branch not found.",
      };
    }

    const programsById = new Map<string, ProgramOption>();

    for (const { program } of branch.branchPrograms) {
      const programId = program.id.toString();
      const compatibleLevels = academicLevelOptions
        .filter((level) => isAcademicLevelAllowedForProgram(program.programType, level.value));

      if (compatibleLevels.length === 0) continue;

      programsById.set(programId, {
        id: programId,
        code: program.code,
        label: program.label,
        programType: program.programType,
        academicLevels: compatibleLevels,
      });
    }

    const programOptions = Array.from(programsById.values())
      .toSorted(sortPrograms);

    return {
      branch: {
        id: branch.id.toString(),
        title: branch.title,
        code: branch.slug,
      },
      programs: programOptions,
    };
  } catch (error) {
    console.error("Failed to fetch admission program options:", error);

    return {
      programs: [],
      error: "Failed to fetch admission program options.",
    };
  }
}

export async function getAdmissionLastSchools(): Promise<AdmissionLastSchoolsResult> {
  try {
    // Read school metadata only. Applicant and student relationships stay private.
    const records = await prisma.lastSchool.findMany({
      where: { verificationStatus: "verified" },
      orderBy: { id: "asc" },
      select: { ...schoolDetailsSelect, id: true },
    });
    const schoolsByIdentity = new Map<string, AdmissionLastSchool>();

    for (const record of records) {
      if (!hasCompleteLastSchoolIdentity(record)) continue;

      const identity = lastSchoolIdentityKey(record);
      if (schoolsByIdentity.has(identity)) continue;

      schoolsByIdentity.set(identity, {
        ...record,
        id: record.id.toString(),
        formattedAddress: formatAddress(record.address),
      });
    }

    return {
      schools: [...schoolsByIdentity.values()].toSorted((left, right) =>
        left.schoolName.localeCompare(right.schoolName) ||
        left.formattedAddress.localeCompare(right.formattedAddress)
      ),
    };
  } catch {
    return {
      schools: [],
      error: "Saved schools are unavailable right now. Please try again to load the school list.",
    };
  }
}
