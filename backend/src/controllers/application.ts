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
        const { startDate, endDate, page, limit, afterId } = req.query;
        const matchStage = buildDateMatchStage(startDate, endDate);
        const limitNum = Math.max(parseInt(limit as string, 10) || 100, 1);

        // Keyset pagination via _id: used for bulk export, where skip() on a
        // deep page would force MongoDB to walk over every skipped document.
        // Filtering by the already-indexed _id instead stays fast regardless
        // of how far into the collection the chunk is.
        if (afterId) {
            const [applications, count] = await Promise.all([
                Application.find({ ...matchStage, _id: { $lt: afterId as string } })
                    .select("-studentCertificate")
                    .sort({ _id: -1 })
                    .limit(limitNum)
                    .lean(),
                Application.countDocuments(matchStage),
            ]);
            return res.status(200).json({ applications, count });
        }

        const pageNum = Math.max(parseInt(page as string, 10) || 1, 1);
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

export { submitApplication, getApplications, downloadCertificate };
