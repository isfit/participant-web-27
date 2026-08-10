import React, { useState, useEffect, useRef } from 'react';
import Header from '../../components/Header/Header';
import { IApplicationForm } from '../../types/types';
//import axios from 'axios';
import { Link } from 'react-router-dom';
import { useAuth } from '../../context/AuthenticationContext';
import styles from './AdminPage.module.css';
import { ROLES } from '../../config/roles';
import { Button } from '@radix-ui/themes';
import cross from '../../../public/cross.svg';
import axiosInstance from '../../api/axios';
import { generateResetLink } from '../../api/auth';

const api_url: string = import.meta.env.VITE_API_URL;
const PAGE_SIZE = 100;
const EXPORT_CHUNK_SIZE = 5000;

const AdminPage: React.FC = () => {
  const [applications, setApplications] = useState<IApplicationForm[]>([]);
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const { user } = useAuth();
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  const [numOfApplciation, setNumOfApplication] = useState(0);
  const [page, setPage] = useState(1);
  const [isExporting, setIsExporting] = useState(false);
  const [exportError, setExportError] = useState<string | undefined>();
  const [resetEmail, setResetEmail] = useState('');
  const [resetLink, setResetLink] = useState<string | undefined>();
  const [resetError, setResetError] = useState<string | undefined>();
  const [resetLoading, setResetLoading] = useState(false);

  const handleGenerateResetLink = async (event: React.FormEvent) => {
    event.preventDefault();
    setResetLoading(true);
    setResetError(undefined);
    setResetLink(undefined);
    try {
      const link = await generateResetLink(resetEmail);
      setResetLink(link);
    } catch (error: any) {
      setResetError(
        error.response?.data?.message || 'Failed to generate reset link',
      );
    } finally {
      setResetLoading(false);
    }
  };

  const toggleMenu = () => {
    setMenuOpen(!menuOpen);
  };

  const handleLogout = () => {
    localStorage.removeItem('authTokens');
    window.location.reload();
  };

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
        setMenuOpen(false);
      }
    };

    document.addEventListener('mousedown', handleClickOutside);

    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [menuRef]);

  const token = JSON.parse(localStorage.getItem('authTokens') || '');

  const fetchApplications = async (
    pageNum: number,
    limit: number,
  ): Promise<{ applications: IApplicationForm[]; count: number }> => {
    try {
      const response = await axiosInstance.get(
        `${api_url}/api/application/applications`,
        {
          headers: {
            Authorization: `Bearer ${token}`,
          },
          params: {
            startDate,
            endDate,
            page: pageNum,
            limit,
          },
        },
      );

      return response.data;
    } catch (error) {
      console.error('Error fetching applications:', error);
      return { applications: [], count: 0 };
    }
  };

  useEffect(() => {
    const getApplications = async () => {
      const { applications: data, count } = await fetchApplications(
        page,
        PAGE_SIZE,
      );
      setApplications(data);
      setNumOfApplication(count);
    };
    getApplications();
  }, [startDate, endDate, page]);

  const totalPages = Math.max(Math.ceil(numOfApplciation / PAGE_SIZE), 1);

  const escapeCSV = (text: unknown) => {
    if (text == null || text === '') return 'N/A';
    return `"${String(text).replace(/"/g, '""')}"`;
  };

  const exportToCSV = async () => {
    setIsExporting(true);
    setExportError(undefined);
    try {
      const allApplications: IApplicationForm[] = [];
      let afterId: string | undefined;
      let total = Infinity;

      // Pull the full dataset through the same endpoint the table already
      // uses successfully, in bounded chunks. Use an _id cursor (afterId)
      // rather than page/skip - skip() gets slower the deeper the page is,
      // since MongoDB has to walk over every skipped document, which timed
      // out on later chunks of a 52k+ row export.
      while (allApplications.length < total) {
        const response = await axiosInstance.get(
          `${api_url}/api/application/applications`,
          {
            headers: {
              Authorization: `Bearer ${token}`,
            },
            params: {
              startDate,
              endDate,
              limit: EXPORT_CHUNK_SIZE,
              afterId,
            },
          },
        );
        const { applications: chunk, count } = response.data;
        total = count;
        if (!chunk || chunk.length === 0) break;
        allApplications.push(...chunk);
        afterId = chunk[chunk.length - 1]._id;
      }

      const csvRows = [
        [
          'Full Name',
          'Email',
          'Phone number',
          'Date of Birth (DD/MM/YYYY)',
          'Gender',
          'Nationality',
          'Continent',
          'Country of Residence',
          'Is Student',
          'Study Field',
          'University',
          'Student Certificate',
          'University Website',
          'Heard of ISFiT via',
          'Is English Speaker',
          'Applying As',
          'Theme Changing Winds Thoughts',
          'Country Changing Winds',
          'Contribution',
          'Financial Support Reason',
          'Full or partial funding',
          'Dependents',
          'Family Income',
          'Can Participate',
          'Traveling to Trondheim from',
          'Other funding info',
          'Consent Visa',
          'Consent Flight',
          'Consent Norwegian law',
          'Consent Return',
          'Consent Personal Details',
          'Consent Attendance',
          'Consent Media',
          'Application Date (DD/MM/YYYY)',
        ],
        ...allApplications.map((app) => [
          escapeCSV(app.fullName),
          escapeCSV(app.email),
          escapeCSV(app.phoneNumber),
          app.dateOfBirth
            ? new Date(app.dateOfBirth).toLocaleDateString('en-GB')
            : 'N/A',
          escapeCSV(app.gender),
          escapeCSV(app.nationality),
          escapeCSV(app.continent),
          escapeCSV(app.residenceCountry),
          app.isStudent ? 'Yes' : 'No',
          escapeCSV(app.studyField),
          escapeCSV(app.university),
          escapeCSV(app.studentCertificateUrl),
          escapeCSV(app.universityWebsite),
          escapeCSV(app.how),
          app.isEnglishSpeaker ? 'Yes' : 'No',
          escapeCSV(app.applyingAs),
          escapeCSV(app.themeCWThoughts),
          escapeCSV(app.countryCW),
          escapeCSV(app.contribution),
          escapeCSV(app.financialSupportReason),
          escapeCSV(app.fullOrPartialFunding),
          app.dependents != null ? escapeCSV(app.dependents) : 'N/A',
          escapeCSV(app.familyIncome),
          escapeCSV(app.canParticipate),
          escapeCSV(app.countryTravelingFrom),
          escapeCSV(app.otherFundingInfo),
          escapeCSV(app.consentVisa),
          app.consentFlight ? 'Yes' : 'No',
          app.consentNorwegianLaw ? 'Yes' : 'No',
          app.consentReturn ? 'Yes' : 'No',
          app.consentPersonalDetails ? 'Yes' : 'No',
          app.consentAttendance ? 'Yes' : 'No',
          escapeCSV(app.consentMedia),
          app.createdAt
            ? new Date(app.createdAt).toLocaleDateString('en-GB')
            : 'N/A',
        ]),
      ];
      const csvContent = csvRows.map((e) => e.join(',')).join('\n');

      const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.setAttribute('href', url);
      link.setAttribute('download', 'applications.csv');
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
    } catch (error) {
      console.error('Error exporting CSV:', error);
      setExportError('Failed to export CSV. Please try again.');
    } finally {
      setIsExporting(false);
    }
  };

  /*const downloadPDF = async (id: string) => {
    try {
      const response = await axios.get(
        `${api_url}/api/application/certificate/${id}`,
        {
          headers: {
            Authorization: `Bearer ${token}`,
          },
          responseType: 'blob',
        },
      );

      const url = window.URL.createObjectURL(
        new Blob([response.data], { type: 'application/pdf' }),
      );
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', 'student_certificate.pdf');
      document.body.appendChild(link);
      link.click();
      link.remove();
    } catch (error) {
      console.error('Error downloading PDF:', error);
    }
  };*/ // Commented out for now

  const downloadPDF = async (url: string | undefined) => {
    //Open the PDF in a new tab
    if (url) window.open(url);
  };

  return (
    <div className={styles.adminOuter}>
      <div
        className={styles.hamburgerMenu}
        onClick={!menuOpen ? toggleMenu : undefined}
      >
        {!menuOpen ? (
          <>
            <div className={styles.hamburgerIconContainer}>
              <div className={styles.hamburgerIcon}></div>
              <div className={styles.hamburgerIcon}></div>
              <div className={styles.hamburgerIcon}></div>
            </div>
          </>
        ) : (
          <div className={styles.hamburgerIconClose}>
            <img
              src={cross}
              className={styles.hamburgerCross}
              alt="Close menu"
            />
          </div>
        )}
      </div>
      <div
        ref={menuRef}
        className={`${styles.sideMenu} ${menuOpen ? styles.open : ''}`}
      >
        <Link to="/faq">FAQ</Link>
        <Link to="/homePage">HomePage</Link>
        {user?.role === ROLES.ADMIN && <Link to="/admin">Admin</Link>}
        {!user && <Link to="/login">Login</Link>}
        {user && <Button onClick={handleLogout}>Logout</Button>}
      </div>
      <div>
        <Header linkTo="/homepage" />
      </div>
      <div>
        <div className={styles.filterContainer}>
          <form onSubmit={handleGenerateResetLink}>
            <label>
              Reset password for
              <input
                type="email"
                value={resetEmail}
                onChange={(e) => {
                  setResetEmail(e.target.value);
                  setResetError(undefined);
                  setResetLink(undefined);
                }}
                placeholder="name@email.com"
                required
              />
            </label>
            <Button disabled={resetLoading}>
              {resetLoading ? 'Generating...' : 'Generate Reset Link'}
            </Button>
          </form>
          {resetError && <div style={{ color: 'red' }}>{resetError}</div>}
          {resetLink && (
            <div>
              <p>Send this link to the user (expires in 24 hours):</p>
              <input type="text" readOnly value={resetLink} onFocus={(e) => e.target.select()} />
              <Button
                type="button"
                onClick={() => navigator.clipboard.writeText(resetLink)}
              >
                Copy
              </Button>
            </div>
          )}
        </div>
        <div className={styles.filterContainer}>
          <label>
            Start Date
            <input
              type="date"
              value={startDate}
              onChange={(e) => {
                setStartDate(e.target.value);
                setPage(1);
              }}
            />
          </label>
          <label>
            End Date
            <input
              type="date"
              value={endDate}
              onChange={(e) => {
                setEndDate(e.target.value);
                setPage(1);
              }}
            />
          </label>
        </div>
        <button onClick={exportToCSV} disabled={isExporting}>
          {isExporting ? 'Exporting...' : 'Export to CSV'}
        </button>
        {exportError && <div style={{ color: 'red' }}>{exportError}</div>}
        <h2>Applicants - ({numOfApplciation})</h2>
        <div className={styles.tableContainer}>
          <table>
            <thead>
              <tr>
                <th>Full Name</th>
                <th>Email</th>
                <th>Phone number</th>
                <th>Date of Birth</th>
                <th>Gender</th>
                <th>Nationality</th>
                <th>Continent</th>
                <th>Country of Residence</th>
                <th>Is Student</th>
                <th>Study Field</th>
                <th>University</th>
                <th>Student Certificate</th>
                <th>University Website</th>
                <th>Heard via</th>
                <th>Is English Speaker</th>
                <th>Applying As</th>
                <th className={styles.textareaTable}>Theme Changing Winds Thoughts</th>
                <th className={styles.textareaTable}>Country Changing Winds</th>
                <th className={styles.textareaTable}>Contribution</th>
                <th className={styles.textareaTable}>
                  Financial Support Reason
                </th>
                <th>Full or partial funding</th>
                <th>Dependents</th>
                <th>Family Income</th>
                <th>Can Participate</th>
                <th>Traveling to Trondheim from</th>
                <th className={styles.textareaTable}>Other funding info</th>
                <th>Consent Visa</th>
                <th>Consent Flight</th>
                <th>Consent Norwegian law</th>
                <th>Consent return</th>
                <th>Consent Personal Details</th>
                <th>Consent Attendance</th>
                <th>Consent Media</th>
                <th>Application Date</th>
              </tr>
            </thead>
            <tbody>
              {applications.map((application) => (
                <tr key={application._id}>
                  <td>{application.fullName}</td>
                  <td>{application.email}</td>
                  <td>{application.phoneNumber}</td>
                  <td>
                    {new Date(application.dateOfBirth).toLocaleDateString()}
                  </td>
                  <td>{application.gender}</td>
                  <td>{application.nationality}</td>
                  <td>{application.continent}</td>
                  <td>{application.residenceCountry}</td>
                  <td>{application.isStudent ? 'Yes' : 'No'}</td>
                  <td>{application.studyField}</td>
                  <td>{application.university}</td>
                  {
                    <td>
                      {application.studentCertificateUrl ? (
                        <button
                          onClick={() =>
                            downloadPDF(application?.studentCertificateUrl)
                          }
                        >
                          Open Certificate
                        </button>
                      ) : (
                        'N/A'
                      )}
                    </td>
                  }{' '}
                  <td>{application.universityWebsite || 'N/A'}</td>
                  <td>{application.how}</td>
                  <td>{application.isEnglishSpeaker ? 'Yes' : 'No'}</td>
                  <td>{application.applyingAs}</td>
                  <td className={styles.textareaTable}>
                    {application.themeCWThoughts}
                  </td>
                  <td className={styles.textareaTable}>
                    {application.countryCW}
                  </td>
                  <td className={styles.textareaTable}>
                    {application.contribution}
                  </td>
                  <td className={styles.textareaTable}>
                    {application.financialSupportReason}
                  </td>
                  <td>{application.fullOrPartialFunding}</td>
                  <td>{application.dependents}</td>
                  <td>{application.familyIncome}</td>
                  <td>{application.canParticipate}</td>
                  <td>{application.countryTravelingFrom}</td>
                  <td className={styles.textareaTable}>
                    {application.otherFundingInfo}
                  </td>
                  <td>{application.consentVisa}</td>
                  <td>{application.consentFlight ? 'Yes' : 'No'}</td>
                  <td>{application.consentNorwegianLaw ? 'Yes' : 'No'}</td>
                  <td>{application.consentReturn ? 'Yes' : 'No'}</td>
                  <td>{application.consentPersonalDetails ? 'Yes' : 'No'}</td>
                  <td>{application.consentAttendance ? 'Yes' : 'No'}</td>
                  <td>{application.consentMedia}</td>
                  <td>
                    {application.createdAt
                      ? new Date(application.createdAt).toLocaleDateString()
                      : 'N/A'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className={styles.paginationContainer}>
          <button
            onClick={() => setPage((p) => Math.max(p - 1, 1))}
            disabled={page <= 1}
          >
            Previous
          </button>
          <span>
            Page {page} of {totalPages}
          </span>
          <button
            onClick={() => setPage((p) => Math.min(p + 1, totalPages))}
            disabled={page >= totalPages}
          >
            Next
          </button>
        </div>
      </div>
    </div>
  );
};

export default AdminPage;
