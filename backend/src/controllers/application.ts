import { Request, Response, NextFunction } from "express";
import Application from "../models/Application";
import { BlobServiceClient } from "@azure/storage-blob";

const submitApplication = async (
    req: Request,
    res: Response,
    next: NextFunction
) => {
    try {
        const AZURE_STORAGE_CONNECTION_STRING =
            process.env.AZURE_STORAGE_CONNECTION_STRING;
        const AZURE_STORAGE_DOWNLOAD_STRING =
            process.env.AZURE_STORAGE_DOWNLOAD_STRING;
        const {
            fullName,
            email,
            phoneNumber,
            dateOfBirth,
            gender,
            nationality,
            continent,
            residenceCountry,
            isStudent,
            studyField,
            university,
            universityWebsite,
            how,
            isEnglishSpeaker,
            applyingAs,
            themeCWThoughts,
            countryCW,
            contribution,
            financialSupportReason,
            fullOrPartialFunding,
            dependents,
            familyIncome,
            canParticipate,
            countryTravelingFrom,
            otherFundingInfo,
            consentVisa,
            consentFlight,
            consentNorwegianLaw,
            consentReturn,
            consentPersonalDetails,
            consentAttendance,
            consentMedia,
        } = req.body;

        const studentCertificate = req.file?.buffer;

        // Upload Certificate to Azure Blob Storage and set the URL in the application
        let studentCertificateUrl: string | undefined;
        if (studentCertificate) {
            // Create the BlobServiceClient object with connection string
            if (!AZURE_STORAGE_CONNECTION_STRING) {
                throw Error("Azure Storage Connection string not found");
            }
            const blobServiceClient = BlobServiceClient.fromConnectionString(
                AZURE_STORAGE_CONNECTION_STRING
            );
            const containerClient = blobServiceClient.getContainerClient(
                "studentcertificates"
            );

            const blobName = `certificate_${email}.pdf`;
            const blockBlobClient =
                containerClient.getBlockBlobClient(blobName);
            const exists = await blockBlobClient.exists();
            if (exists) {
                await blockBlobClient.delete();
            }
            await blockBlobClient.upload(
                studentCertificate,
                studentCertificate.length
            );

            // Get the URL of the uploaded blob
            const blobUrl = blockBlobClient.url;
            studentCertificateUrl = `${blobUrl}?${AZURE_STORAGE_DOWNLOAD_STRING}`;
        } else {
            studentCertificateUrl = undefined;
        }

        const newApplication = new Application({
            fullName,
            email,
            phoneNumber,
            dateOfBirth,
            gender,
            nationality,
            continent,
            residenceCountry,
            isStudent,
            studyField,
            university,
            universityWebsite,
            how,
            studentCertificate,
            studentCertificateUrl,
            isEnglishSpeaker,
            applyingAs,
            themeCWThoughts,
            countryCW,
            contribution,
            financialSupportReason,
            fullOrPartialFunding,
            dependents,
            familyIncome,
            canParticipate,
            countryTravelingFrom,
            otherFundingInfo,
            consentVisa,
            consentFlight,
            consentNorwegianLaw,
            consentReturn,
            consentPersonalDetails,
            consentAttendance,
            consentMedia,
        });

        await newApplication.save();

        res.status(201).json({
            message: "Application submitted successfully",
            application: newApplication,
        });
    } catch (error: any) {
        if (error.name === "ValidationError") {
            const errors = Object.values(error.errors).map((e: any) => ({
                msg: e.message,
            }));
            return res.status(400).json({ errors });
        }
        if (error.code === 11000) {
            return res.status(400).json({
                errors: [{ msg: "An application with these details already exists" }],
            });
        }
        next(error);
    }
};

const buildDateMatchStage = (startDate: unknown, endDate: unknown) => {
    const dateFilter: any = {};
    if (startDate) {
        dateFilter.$gte = new Date(startDate as string);
    }
    if (endDate) {
        const adjustedEndDate = new Date(endDate as string);
        adjustedEndDate.setHours(23, 59, 59, 999);
        dateFilter.$lte = adjustedEndDate;
    }
    return startDate || endDate ? { createdAt: dateFilter } : {};
};

const getApplications = async (
    req: Request,
    res: Response,
    next: NextFunction
) => {
    try {
        const { startDate, endDate, page, limit } = req.query;
        const matchStage = buildDateMatchStage(startDate, endDate);

        const pageNum = Math.max(parseInt(page as string, 10) || 1, 1);
        const limitNum = Math.max(parseInt(limit as string, 10) || 100, 1);
        const skip = (pageNum - 1) * limitNum;

        const [applications, count] = await Promise.all([
            Application.find(matchStage)
                .select("-studentCertificate")
                .sort({ createdAt: -1 })
                .skip(skip)
                .limit(limitNum)
                .lean(),
            Application.countDocuments(matchStage),
        ]);

        res.status(200).json({ applications, count });
    } catch (error) {
        next(error);
    }
};

const csvField = (value: unknown): string => {
    if (value === null || value === undefined || value === "") return "N/A";
    return `"${String(value).replace(/"/g, '""')}"`;
};

const csvDate = (value: unknown): string => {
    if (!value) return "N/A";
    const d = new Date(value as string);
    const day = String(d.getDate()).padStart(2, "0");
    const month = String(d.getMonth() + 1).padStart(2, "0");
    return `${day}/${month}/${d.getFullYear()}`;
};

const CSV_HEADERS = [
    "Full Name", "Email", "Phone number", "Date of Birth (DD/MM/YYYY)",
    "Gender", "Nationality", "Continent", "Country of Residence", "Is Student",
    "Study Field", "University", "Student Certificate", "University Website",
    "Heard of ISFiT via", "Is English Speaker", "Applying As",
    "Theme Changing Winds Thoughts", "Country Changing Winds", "Contribution",
    "Financial Support Reason", "Full or partial funding", "Dependents",
    "Family Income", "Can Participate", "Traveling to Trondheim from",
    "Other funding info", "Consent Visa", "Consent Flight",
    "Consent Norwegian law", "Consent Return", "Consent Personal Details",
    "Consent Attendance", "Consent Media", "Application Date (DD/MM/YYYY)",
];

const exportApplicationsCSV = async (
    req: Request,
    res: Response,
    next: NextFunction
) => {
    try {
        const { startDate, endDate } = req.query;
        const matchStage = buildDateMatchStage(startDate, endDate);

        res.setHeader("Content-Type", "text/csv; charset=utf-8");
        res.setHeader(
            "Content-Disposition",
            'attachment; filename="applications.csv"'
        );
        res.write(CSV_HEADERS.join(",") + "\n");

        const cursor = Application.find(matchStage)
            .select("-studentCertificate")
            .sort({ createdAt: -1 })
            .lean()
            .cursor();

        for await (const app of cursor) {
            const row = [
                csvField(app.fullName),
                csvField(app.email),
                csvField(app.phoneNumber),
                csvDate(app.dateOfBirth),
                csvField(app.gender),
                csvField(app.nationality),
                csvField(app.continent),
                csvField(app.residenceCountry),
                app.isStudent ? "Yes" : "No",
                csvField(app.studyField),
                csvField(app.university),
                csvField(app.studentCertificateUrl),
                csvField(app.universityWebsite),
                csvField(app.how),
                app.isEnglishSpeaker ? "Yes" : "No",
                csvField(app.applyingAs),
                csvField(app.themeCWThoughts),
                csvField(app.countryCW),
                csvField(app.contribution),
                csvField(app.financialSupportReason),
                csvField(app.fullOrPartialFunding),
                app.dependents != null ? csvField(app.dependents) : "N/A",
                csvField(app.familyIncome),
                csvField(app.canParticipate),
                csvField(app.countryTravelingFrom),
                csvField(app.otherFundingInfo),
                csvField(app.consentVisa),
                app.consentFlight ? "Yes" : "No",
                app.consentNorwegianLaw ? "Yes" : "No",
                app.consentReturn ? "Yes" : "No",
                app.consentPersonalDetails ? "Yes" : "No",
                app.consentAttendance ? "Yes" : "No",
                csvField(app.consentMedia),
                csvDate(app.createdAt),
            ];
            res.write(row.join(",") + "\n");
        }
        res.end();
    } catch (error) {
        next(error);
    }
};

const downloadCertificate = async (
    req: Request,
    res: Response,
    next: NextFunction
) => {
    try {
        const { id } = req.params;
        const application = await Application.findById(id);

        if (!application || !application.studentCertificate) {
            return res.status(404).json({ message: "File not found" });
        }

        const fileName = `certificate_${application.fullName.replace(/\s/g, "_").replace(/[^\x00-\x7F]/g, "")}.pdf`;

        res.setHeader(
            "Content-Disposition",
            `attachment; filename="${fileName}"`
        );
        res.setHeader("Content-Type", "application/pdf");
        res.send(application.studentCertificate);
    } catch (error) {
        next(error);
    }
};

export { submitApplication, getApplications, exportApplicationsCSV, downloadCertificate };
