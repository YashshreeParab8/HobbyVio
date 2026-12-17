package com.hobbyvio.hobbyviobackend.entity;

import jakarta.persistence.*;
import lombok.Data;

@Entity
@Table(name = "lessons")
@Data
public class Lesson {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    @Column(name = "lesson_id")
    private Integer lessonId;

    @Column(name = "roadmap_id", nullable = false)
    private Integer roadmapId;

    @Column(name = "sequence_order", nullable = false)
    private Integer sequenceOrder;

    @Column(name = "lesson_title", nullable = false)
    private String lessonTitle;

    @Column(nullable = false, columnDefinition = "TEXT")
    private String description;

    @Column(name = "tutorial_url", nullable = false)
    private String tutorialUrl;

    @Column(name = "duration_minutes", nullable = false)
    private Integer durationMinutes = 15;

    @Column(name = "points_reward", nullable = false)
    private Integer pointsReward = 25;
}