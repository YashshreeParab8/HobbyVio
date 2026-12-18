package com.hobbyvio.hobbyviobackend.repository;



import org.springframework.data.jpa.repository.JpaRepository;

import com.hobbyvio.hobbyviobackend.entity.WorkshopRegistration;

public interface WorkshopRegistrationRepository extends JpaRepository<WorkshopRegistration, Integer> {
    boolean existsByUserIdAndListingId(Integer userId, Integer listingId);
}