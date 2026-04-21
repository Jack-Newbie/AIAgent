export type User = {
    id: string;
    email: string;
    username: string;
    avatar?: string | null;
    emailVerified: boolean;
    emailType: EmailType;
    apiToken?: string | null;
    apiTokenIv?: string | null;
    status: UserStatus;
    bannedAt?: Date | null;
    bannedReason?: string | null;
    createdAt: Date;
    updatedAt: Date;
};

export enum EmailType {
    QQ = 'QQ',
    EDU = 'EDU'
}

export enum UserStatus {
    ACTIVE = 'ACTIVE',
    BANNED = 'BANNED',
    SUSPENDED = 'SUSPENDED'
}

export type VerificationCode = {
    id: string;
    email: string;
    code: string;
    expiresAt: Date;
    createdAt: Date;
};

export type Contest = {
    id: string;
    title: string;
    description: string;
    coverImage?: string | null;
    startAt: Date;
    endAt: Date;
    status: ContestStatus;
    createdAt: Date;
    tracks?: Track[];
};

export type Track = {
    id: string;
    contestId: string;
    title: string;
    description: string;
    difyWorkflowId: string;
    submissions?: Submission[];
};

export type Submission = {
    id: string;
    userId: string;
    trackId: string;
    prompt: string;
    imageUrl: string;
    status: SubmissionStatus;
    createdAt: Date;
    updatedAt: Date;
    user?: User;
    track?: Track;
    likes?: Like[];
    comments?: Comment[];
};

export type Like = {
    userId: string;
    submissionId: string;
    user?: User;
    submission?: Submission;
};

export type Comment = {
    id: string;
    userId: string;
    submissionId: string;
    parentId?: string | null;
    content: string;
    createdAt: Date;
    updatedAt: Date;
    user?: User;
    submission?: Submission;
    parent?: Comment;
    replies?: Comment[];
};

export enum ContestStatus {
    DRAFT = 'DRAFT',
    ACTIVE = 'ACTIVE',
    ENDED = 'ENDED'
}

export enum SubmissionStatus {
    PENDING = 'PENDING',
    APPROVED = 'APPROVED',
    REJECTED = 'REJECTED'
}

export type Admin = {
    id: string;
    email: string;
    password: string;
    role: AdminRole;
    createdAt: Date;
};

export enum AdminRole {
    SUPER_ADMIN = 'SUPER_ADMIN',
    ADMIN = 'ADMIN'
}

export type Notification = {
    id: string;
    userId: string;
    type: NotificationType;
    title: string;
    content: string;
    isRead: boolean;
    link?: string | null;
    createdAt: Date;
    user?: User;
};

export enum NotificationType {
    SYSTEM = 'SYSTEM',
    COMMENT = 'COMMENT',
    LIKE = 'LIKE',
    FOLLOW = 'FOLLOW',
    SUBMISSION = 'SUBMISSION'
}

export type TextToImageData = {
    id: string;
    userId: string;
    prompt: string;
    imageUrl: string;
    createdAt: Date;
    updatedAt: Date;
    user?: User;
};

export type Conversation = {
    id: string;
    userId: string;
    title: string;
    isActive: boolean;
    createdAt: Date;
    updatedAt: Date;
    user?: User;
    messages?: Message[];
};

export type Message = {
    id: string;
    userId?: string | null;
    conversationId: string;
    role: MessageRole;
    content: string;
    images: string[];
    duration?: string | null;
    createdAt: Date;
    user?: User | null;
    conversation?: Conversation;
};

export enum MessageRole {
    USER = 'USER',
    ASSISTANT = 'ASSISTANT'
}
