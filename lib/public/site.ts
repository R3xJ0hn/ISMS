export const SCHOOL = {
  name: "Datamex College of Saint Adeline",
  siteName: "Datamex Meycauayan",
  assets: {
    logo: "https://res.cloudinary.com/dghjtnxjw/image/upload/v1772363064/uploads/czeccbdle54njfottdz1.png",
    campus: "https://res.cloudinary.com/dghjtnxjw/image/upload/v1772362161/uploads/uzmj1kgeurubodkbxpu4.jpg",
    banner: "https://res.cloudinary.com/dghjtnxjw/image/upload/v1772361809/uploads/tsulcyttkz5ijntl5wpi.png",
    hero: "https://res.cloudinary.com/dghjtnxjw/image/upload/v1772361480/uploads/obfeeocicbq2qm95osmn.png",
  },
  contact: {
    phone: "(02) 921 8350",
    email: "datamex_registrar@stadeline.edu.ph",
    officialWebsite: "https://www.stadeline.education/",
    facebook: "https://www.facebook.com/datamexcollegeofstadelinemeycauayan/",
    map: "https://maps.app.goo.gl/AYHnJy3oRhh6HsfC8",
    address: "Datamex bldg., Ngusong Buwaya St., Brgy Saluysoy Meycauayan City Bulacan",
  },
} as const;

export type SchoolBrand = {
  schoolName: string;
  schoolSubtitle: string;
  fullName: string;
  shortName: string;
  abbreviation: string;
  portalLabel: string;
  logoUrl: string;
  isDefault: boolean;
};

export function schoolBrand(settings: { schoolName: string; schoolSubtitle?: string; logoUrl: string }): SchoolBrand {
  const schoolName = settings.schoolName.trim() || SCHOOL.siteName;
  const isDefault = schoolName === SCHOOL.siteName;
  // Preserve the original wordmark and the different ways the site refers to the school.
  return {
    schoolName,
    schoolSubtitle: settings.schoolSubtitle?.trim() ?? "",
    isDefault,
    fullName: isDefault ? SCHOOL.name : schoolName,
    shortName: isDefault ? "Datamex" : schoolName,
    abbreviation: isDefault ? "DCSA" : schoolName,
    portalLabel: isDefault ? "MyDCSAePortal" : "School portal",
    logoUrl: settings.logoUrl || (isDefault ? SCHOOL.assets.logo : ""),
  };
}
